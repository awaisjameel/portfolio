---
title: How to parse US addresses in Laravel without an API
description: Split a one-line US address into street, unit, city, state, and ZIP in Laravel, with real examples of what a rule-based parser gets right and wrong.
date: 2026-12-31
tags: [Laravel, PHP, Data quality]
---

People type an address into one box. Your database wants a street, a unit, a city, a state, and a ZIP code. In insurance software that gap comes up constantly, because a quote starts from the address.

You can close it with a paid address API. Often you don't need one just to split the text. Here's how I do it, and where the approach stops working.

## Work backwards from the ZIP

The start of a US address is messy, but the end is predictable. So read it from right to left:

1. The last part is a ZIP code, either `62704` or `62704-1234`.
2. Before it is a two-letter state.
3. Before that is the city.
4. Whatever remains is the street, perhaps with a unit.

The first two steps are easy to check, because there's a fixed list of states and a fixed ZIP format. If they fail, stop there. It's better to ask the person again than to store a guess.

The hard part is the line between the street and the city. With commas, it's marked for you. Without them, you need a clue, and the best one is the street suffix: `St`, `Ave`, `Blvd`, and so on. Find the last suffix, and the city usually starts after it.

## Using the package

I packaged these rules as [laravel-address-parser](https://packagist.org/packages/awaisjameel/laravel-address-parser). It makes no network calls.

```bash
composer require awaisjameel/laravel-address-parser
```

```php
use Awaisjameel\LaravelAddressParser\LaravelAddressParser;

LaravelAddressParser::parseAddressString('500 Elm Avenue Apt 4B Metropolis NY 10001');
```

```php
[
    'address1' => '500 Elm Avenue',
    'address2' => 'APT 4B',
    'city' => 'Metropolis',
    'state' => 'NY',
    'zip' => '10001',
    'county' => null,
]
```

## What it handles

These are actual results, run on Laravel 13:

| Input                                         | Street           | Unit      | City        |
| --------------------------------------------- | ---------------- | --------- | ----------- |
| `350 5th Ave Fl 21 New York NY 10118`         | 350 5th Ave      | FL 21     | New York    |
| `77 Broadway St #12 Gotham NJ 07001`          | 77 Broadway St   | #12       | Gotham      |
| `123 Main St, Suite 200, St. Louis, MO 63101` | 123 Main St      | SUITE 200 | St Louis    |
| `45 Lake Shore Dr Lake Forest IL 60045`       | 45 Lake Shore Dr | none      | Lake Forest |
| `500 Main St Ste 4 Florence KY 41042`         | 500 Main St      | STE 4     | Florence    |

The last one is a trap. `Fl` means floor, and Florence starts with it, so unit words have to match as whole words. Notice too that `St. Louis` loses its period. Compare city names with that in mind.

## What it refuses

A parser that rejects an address is more useful than one that returns a wrong answer. These all throw an `AddressParsingException`:

- `100 Broadway New York NY 10005`. Broadway has no suffix, so nothing marks where the street ends. Add commas and it parses.
- `9 Elm St Avenue MD 20609`. Avenue is a real town in Maryland, and its name is also a street suffix. Commas fix this one too.
- `PO Box 123, Austin, TX 78701`. PO boxes aren't supported. If you mail things to customers, check for a PO box before you call the parser.
- `123 Main St Springfield ZZ 62704`. There's no state called ZZ.
- `221B Baker Street, London NW1 6XE`. It only reads US addresses.

Most of these come down to missing commas. If you control the form, a placeholder such as `123 Main St, Springfield, IL 62704` improves your data for free.

## Using it in a form

Keep what the person typed, next to the parsed fields:

```php
use Awaisjameel\LaravelAddressParser\AddressParsingException;
use Awaisjameel\LaravelAddressParser\LaravelAddressParser;

try {
    $address = LaravelAddressParser::parseAddressString($request->string('address')->value());
} catch (AddressParsingException) {
    return back()->withInput()->withErrors([
        'address' => 'Enter the address as: 123 Main St, Springfield, IL 62704',
    ]);
}

$customer->addresses()->create([
    ...$address,
    'raw' => $request->string('address')->value(),
]);
```

The `raw` column looks redundant until the day you improve your rules and want to run the old addresses again.

I also write my own error message there. The exception explains what the parser couldn't find, which helps in a log but not on a form.

## Cleaning up a whole table

For an import, don't let one bad row stop the job. Save the good ones and collect the rest:

```php
Lead::whereNull('zip')->chunkById(500, function ($leads) {
    foreach ($leads as $lead) {
        try {
            $lead->update(LaravelAddressParser::parseAddressString($lead->raw_address));
        } catch (AddressParsingException $exception) {
            $lead->update(['address_error' => $exception->getMessage()]);
        }
    }
});
```

Then group by `address_error`. A few causes usually explain most of the failures, and you can fix them together.

## When you still need an address API

A parser tells you the text is shaped like an address. It can't tell you the building exists. `500 Elm Avenue, Metropolis` parses perfectly.

Use an address service when you need to know that mail will arrive, when you need coordinates, or when you handle addresses from many countries. Parsing first still helps. It catches the broken ones before you pay to look them up.

For quoting, I treat it as the first step: get clean fields, then look up the property. The rest of that process is in my [One Pro Suite case study](/work/one-pro-suite), and the next problem is [calling many carriers at once](/writing/insurance-carrier-api-integration-laravel).
