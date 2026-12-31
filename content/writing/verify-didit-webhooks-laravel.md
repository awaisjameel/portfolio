---
title: How to verify Didit webhooks in Laravel
description: Verify Didit webhook signatures in Laravel with X-Signature-V2, avoid the JSON encoding traps that break it, and handle retries without duplicates.
date: 2026-12-31
tags: [Laravel, Didit, Webhooks]
---

A Didit webhook tells your app that someone passed or failed an identity check. If you accept a forged one, you've approved a stranger, so the signature has to be checked properly. When that check fails, all you know is that two hashes don't match.

I maintain a [community-built Didit client for Laravel](https://packagist.org/packages/awaisjameel/didit-laravel-client). It isn't an official Didit package. The code below verifies webhooks the same way, and works with or without the package.

## Which signature to check

Didit sends more than one signature with each webhook. They're all HMAC-SHA256, keyed with your destination's secret, but they sign different things:

| Header               | What it signs                                 | Use it?                               |
| -------------------- | --------------------------------------------- | ------------------------------------- |
| `X-Signature-V2`     | The JSON body, re-encoded in a canonical form | Yes, this is the one Didit recommends |
| `X-Signature`        | The raw body, byte for byte                   | Yes, if nothing touches the body      |
| `X-Signature-Simple` | Only the timestamp, session, status, and type | Avoid it                              |

The simple signature doesn't cover the decision data. Someone could change the rest of the payload and it would still match.

There's also `X-Signature-V2-Previous` and `X-Signature-Previous`. Didit sends them for 24 hours after you rotate a secret, so accept them too, or webhooks can fail during a rotation.

## Why the obvious code fails

The first attempt usually looks like this:

```php
$payload = $request->all();
ksort($payload);

$expected = hash_hmac('sha256', json_encode($payload), $secret);
```

It looks right, and it doesn't match. For a small test payload, PHP produces this:

```json
{ "decision": { "name": "Jos\u00e9", "url": "https:\/\/x.test\/a", "meta": [] } }
```

The canonical form is this:

```json
{ "decision": { "meta": {}, "name": "José", "url": "https://x.test/a" } }
```

Three things are wrong:

- `ksort` only sorts the top level. Nested objects need sorting too.
- PHP escapes the slashes and the accented letter.
- The empty object `{}` becomes an empty array `[]`, because decoding to arrays loses the difference.

Numbers are a fourth trap. A score of `92.0` has to be written as `92`, so don't turn on `JSON_PRESERVE_ZERO_FRACTION`.

## Building the canonical form

Decode to objects instead of arrays, sort every level, and turn off the escaping:

```php
function canonicalize(mixed $value): mixed
{
    if ($value instanceof stdClass) {
        $properties = get_object_vars($value);
        ksort($properties, SORT_STRING);

        $sorted = new stdClass;
        foreach ($properties as $key => $item) {
            $sorted->{(string) $key} = canonicalize($item);
        }

        return $sorted;
    }

    if (is_array($value)) {
        return array_map(canonicalize(...), $value);
    }

    return is_float($value) && $value === (float) (int) $value ? (int) $value : $value;
}

function canonicalJson(string $rawBody): string
{
    return json_encode(
        canonicalize(json_decode($rawBody, false, 512, JSON_THROW_ON_ERROR)),
        JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES
            | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_LINE_TERMINATORS
    );
}
```

Then compare in constant time:

```php
$expected = hash_hmac('sha256', canonicalJson($request->getContent()), $secret);

abort_unless(hash_equals($expected, (string) $request->header('X-Signature-V2')), 401);
```

Use `$request->getContent()`, not `$request->all()`. Laravel's middleware can trim strings and turn empty ones into null, and either change alters the result. Keep PHP's `serialize_precision` at its default of `-1` as well, or decimal numbers can come out differently.

## Check the time, using the signed value

A valid webhook can be captured and sent again later, so reject old ones. Five minutes is the usual limit.

Neither full-payload signature covers the `X-Timestamp` header, so a replayed request could carry a new one. Read `timestamp` from the signed body, and use the header only as a second check that must agree with it. Didit signs each retry again with a new timestamp, so a strict limit doesn't block real retries.

## The short version, with the package

The package does all of the above, including secret rotation:

```bash
composer require awaisjameel/didit-laravel-client
```

Put the route in `routes/api.php`, so CSRF protection doesn't reject it:

```php
use AwaisJameel\DiditLaravelClient\Exceptions\WebhookVerificationException;
use AwaisJameel\DiditLaravelClient\Facades\DiditLaravelClient;

Route::post('didit/webhook', function (Request $request) {
    try {
        DiditLaravelClient::processWebhook($request);
    } catch (WebhookVerificationException) {
        abort(401, 'Invalid webhook');
    }

    return response()->json(['received' => true]);
});
```

Once a webhook is verified, the package fires a `DiditWebhookReceived` event with the payload.

## Handle each event once

Didit retries a failed delivery only twice, first after about a minute and then after about four more. So answer quickly, and push the real work to a queue.

Retries also mean the same event can arrive twice. Use `event_id` as the key. The session ID and status together aren't enough, because a session can return to a status it already had. This runs inside the queued job:

```php
DB::transaction(function () use ($payload) {
    $isNew = DB::table('didit_events')->insertOrIgnore([
        'event_id' => $payload['event_id'],
        'created_at' => now(),
    ]);

    if ($isNew === 0) {
        return;
    }

    // Update the customer here, in the same transaction.
});
```

This needs a unique index on `event_id`. Keeping both writes in one transaction means a crash halfway through leaves nothing behind, so the job can safely run again.

Events can also arrive out of order. Before you overwrite a newer status with an older one, compare the times, or fetch the session from Didit and trust that.

## When it still doesn't match

Check these in order:

1. The secret belongs to this webhook destination, not to another environment.
2. Nothing in front of Laravel, such as a proxy, rewrites the body.
3. You're hashing the original body, not a re-encoded copy.
4. The server clock is right.

Don't log the full payload while you debug. It holds someone's identity data. Log which signature you tried and whether it matched.

Didit's [webhook guide](https://docs.didit.me/integration/webhooks) is the reference for headers and event types, and it's worth checking before you ship. For how this fits into a larger product, see my [MenScript case study](/work/menscript), where identity verification is one step in every order.
