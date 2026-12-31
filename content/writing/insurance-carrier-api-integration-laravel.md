---
title: Integrating many insurance carrier APIs in Laravel
description: How to call many insurance carrier APIs from Laravel at once, so one slow or broken carrier never holds up the quote. With tested code.
date: 2026-12-31
tags: [Laravel, Insurance, Integrations]
---

When an insurance agent asks for a quote, the platform behind the screen may have to call every carrier it supports. They all want different fields, they fail in different ways, and some take far longer than others.

I've built software for the U.S. insurance industry since late 2019, and I've been the primary contributor to [RocketMGA and RocketFlood](/work/rocketmga) since 2020. This is the shape I'd use for carrier integrations in Laravel. The code is a simplified example, not taken from either product, and I've left out the imports.

## Start with the results, not the requests

It's tempting to begin with the first carrier's documentation. Begin with what your product needs back:

```php
enum QuoteStatus: string
{
    case Quoted = 'quoted';
    case Declined = 'declined';
    case Unavailable = 'unavailable';
    case Failed = 'failed';
}

final readonly class CarrierQuote
{
    public function __construct(
        public string $carrier,
        public QuoteStatus $status,
        public ?int $premiumCents = null,
    ) {}
}
```

The status is the important part. "Declined" means the carrier looked at the property and said no. "Unavailable" means nobody answered. An agent does something different in each case, so don't merge them into one error. Store money in cents, because floats and premiums don't mix.

## Give each carrier one class

Each carrier gets a class that knows two things: how to ask, and how to read the answer.

```php
interface Carrier
{
    public function key(): string;

    public function request(Pool $pool, array $application): mixed;

    public function parse(Response $response): CarrierQuote;
}
```

```php
final class AcmeFlood implements Carrier
{
    public function key(): string
    {
        return 'acme-flood';
    }

    public function request(Pool $pool, array $application): mixed
    {
        return $pool->as($this->key())
            ->withToken(config('services.acme.token'))
            ->connectTimeout(3)
            ->timeout(15)
            ->post('https://api.acme.test/quotes', [
                'zipCode' => $application['zip'],
                'yearBuilt' => $application['year_built'],
            ]);
    }

    public function parse(Response $response): CarrierQuote
    {
        return new CarrierQuote(
            $this->key(),
            QuoteStatus::Quoted,
            (int) round($response->json('premium') * 100),
        );
    }
}
```

The carrier's field names stay inside this class. The rest of the product uses your own names. When a carrier renames a field, you change one file.

## Call them together

`Http::pool` sends the requests at the same time:

```php
final class QuoteCarriers
{
    /** @param list<Carrier> $carriers */
    public function __construct(private array $carriers) {}

    /** @return array<string, CarrierQuote> */
    public function quote(array $application): array
    {
        $responses = Http::pool(fn (Pool $pool) => array_map(
            fn (Carrier $carrier) => $carrier->request($pool, $application),
            $this->carriers,
        ));

        $quotes = [];
        foreach ($this->carriers as $carrier) {
            $quotes[$carrier->key()] = $this->result($carrier, $responses[$carrier->key()]);
        }

        return $quotes;
    }

    private function result(Carrier $carrier, mixed $response): CarrierQuote
    {
        if ($response instanceof ConnectionException) {
            return new CarrierQuote($carrier->key(), QuoteStatus::Unavailable);
        }

        if (! $response instanceof Response || $response->failed()) {
            return new CarrierQuote($carrier->key(), QuoteStatus::Failed);
        }

        try {
            return $carrier->parse($response);
        } catch (Throwable $exception) {
            report($exception);

            return new CarrierQuote($carrier->key(), QuoteStatus::Failed);
        }
    }
}
```

Here's a test on Laravel 13 with five local endpoints: two healthy, one returning a 500, one refusing connections, and one that took six seconds, all with a two-second timeout. The whole pool finished in 2.2 seconds. Three behaviors are worth knowing:

- **A failed connection doesn't throw.** The exception comes back in the results, in that carrier's place. If you call `->json()` on it without checking, that's where your code breaks.
- **Results arrive in the order they finish.** Name each request with `as()` and read it by name. Don't loop over the results and assume your original order.
- **Everything runs at once by default.** Pass `concurrency: 5` if you call many carriers or share a rate limit.

## Show quotes as they arrive

A pool waits for its slowest member. That's fine when every carrier answers in a second or two. When some take twenty, the agent is staring at a spinner while finished quotes sit in memory.

At that point, give each carrier its own queued job. Each job saves its result and broadcasts it, so quotes appear one by one:

```php
Bus::batch(
    collect($carriers)->map(fn (Carrier $carrier) => new RequestCarrierQuote($quoteId, $carrier->key()))
)->allowFailures()->dispatch();
```

`allowFailures()` keeps one failed carrier from cancelling the rest. You need queue workers and a realtime channel for this, so I'd start with the pool and move when the waiting becomes a real complaint. The carrier classes barely change.

## Be careful what you retry

Asking for a price is usually safe to repeat. Binding a policy or taking a payment isn't. If a bind request times out, you don't know whether the carrier acted on it. Look up its status first, and only then decide.

Even for quotes, retry only what might recover, such as a dropped connection or a 503. Sending the same invalid ZIP code three times gives you three rejections.

## Test the bad days

You'll see plenty of healthy responses while you build. Fake the other kinds:

```php
Http::preventStrayRequests();

Http::fake([
    'fast.test/*' => Http::response(['premium' => 812.40]),
    'down.test/*' => Http::failedConnection(),
    'broken.test/*' => Http::response('Server error', 500),
]);
```

Given those three carriers, the class above returns one quote for 81,240 cents, one `unavailable`, and one `failed`. I'd write that test before the second carrier class.

## What I'd do from the first day

- Save each carrier's request and response, with personal data and credentials removed. You'll need them when a carrier asks what you sent.
- Cache property lookups. The building doesn't change between two quotes.
- Track response time and failures per carrier, so you notice a problem before agents do.
- Put an off switch on every carrier.

The same structure works for shipping rates, travel prices, or anything else that waits on several outside services. For a larger version, with forms built from schemas and quotes arriving live, see the [One Pro Suite architecture](/work/one-pro-suite). If you're planning something similar, [tell me about it](/contact).
