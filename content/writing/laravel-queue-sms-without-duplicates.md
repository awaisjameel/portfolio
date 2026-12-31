---
title: How to send SMS from Laravel queues without duplicates
description: Queue retries can text the same customer twice. How to send SMS from Laravel with Twilio or Telnyx safely, and what to do when you can't tell if it sent.
date: 2026-12-31
tags: [Laravel, SMS, Queues]
---

Laravel's queues make retries easy. For most jobs that's what you want. For a text message, it can mean the same customer hears from you three times.

Here's how it happens. Your worker sends the request, the provider accepts the message, and then the worker dies or the connection drops before the answer reaches you. The message went out, but your app doesn't know. If the job retries, it sends another.

I had to design around this in [Texto](https://github.com/awaisjameel/texto), my open-source messaging package for Laravel. These are the rules it follows, with the code simplified. They apply just as well if you call Twilio or Telnyx yourself.

## Save the message before you send it

Create a row first, with the status `queued`. Give the job that row's ID:

```php
$message = Message::create([
    'to' => $phone,
    'body' => $body,
    'status' => 'queued',
]);

SendMessage::dispatch($message->id);
```

Now there's one record for each message you meant to send. The job updates that row, and never makes its own. If the job runs again and finds the row already sent, it stops:

```php
if ($message->status !== 'queued') {
    return;
}
```

## Try once

This feels wrong at first, but give the job a single attempt:

```php
class SendMessage implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(public int $messageId) {}

    public function middleware(): array
    {
        return [
            (new WithoutOverlapping("send-message:{$this->messageId}"))
                ->dontRelease()
                ->expireAfter(180),
        ];
    }
}
```

`WithoutOverlapping` stops two workers from sending the same row at the same moment. It needs a cache that all your workers share.

You can still retry, but only when you know the message wasn't accepted. A 429 response is the clear case: the provider is telling you it refused the request because you're going too fast. Wait a little and try again, inside the same job. After a timeout you can't tell either way, so don't retry it.

## Add a status for "I don't know"

Most code has two outcomes, sent and failed. Sending over a network has three. If the job dies partway, you can't honestly pick either one, so record that:

```php
public function failed(?Throwable $exception): void
{
    Message::whereKey($this->messageId)
        ->whereNull('provider_message_id')
        ->whereIn('status', ['queued', 'sending'])
        ->update(['status' => 'ambiguous']);
}
```

An ambiguous message is one a person or a script should check against the provider's records. It must never be sent again automatically. Marking it `failed` would be a small lie, and sooner or later somebody would add a "resend failed messages" button.

## Track delivery separately

When the provider answers with a message ID, it has accepted the job. The phone might still be off. The final result comes later, in a webhook.

Webhooks can arrive late, twice, or in the wrong order. So a `sent` notice may turn up after `delivered`. Rank your statuses, and only ever move forward:

```php
enum MessageStatus: string
{
    case Ambiguous = 'ambiguous';
    case Queued = 'queued';
    case Sending = 'sending';
    case Sent = 'sent';
    case Delivered = 'delivered';
    case Undelivered = 'undelivered';
    case Failed = 'failed';

    public function rank(): int
    {
        return match ($this) {
            self::Ambiguous => 0,
            self::Queued => 1,
            self::Sending => 2,
            self::Sent => 3,
            self::Delivered, self::Undelivered, self::Failed => 4,
        };
    }

    public function progressesTo(self $next): bool
    {
        return $next->rank() > $this->rank();
    }
}
```

Lock the row while you check and update it. Otherwise two webhooks can read the same old status and both believe they're moving it forward.

`Ambiguous` has the lowest rank on purpose. If a late webhook proves the message was delivered, that answer should win.

## Check who's calling

Anyone can post to your webhook address, so verify the signature. The providers differ:

- **Twilio** signs the full URL along with the form values. If your app sits behind a proxy, set up trusted proxies first. Without them, Laravel may see `http` where Twilio signed `https`, and every check fails.
- **Telnyx** signs the timestamp and the raw body with an Ed25519 key. You need PHP's Sodium extension, and the public key from your account, not your API key.

## Or let the package do it

Texto applies all of this for Twilio, Telnyx, and the WhatsApp Cloud API:

```bash
composer require awaisjameel/texto
php artisan texto:install
```

```php
use Awaisjameel\Texto\Facades\Texto;

Texto::send('+14155552671', 'Your order is ready.', [
    'driver' => 'telnyx',
    'metadata' => ['order_id' => 123],
]);
```

Set `TEXTO_QUEUE=true` and it creates the row, dispatches the job, checks the webhooks, and moves the status forward for you.

## The limit

No queue can promise that an outside service acts exactly once. There will always be a moment between "they accepted it" and "I saved that". What you can choose is what happens in that moment. For text messages, I'd rather look into one uncertain message than send the same one twice.

Payments have the same problem, and so do [carrier APIs that bind a policy](/writing/insurance-carrier-api-integration-laravel).
