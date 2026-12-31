---
title: 'Blue/green deployment in Laravel: migrations and queues'
description: Blue/green deployment gives Laravel instant rollback, until a migration breaks it. How to handle the database, queues, and sessions between two versions.
date: 2026-12-31
tags: [Laravel, AWS, Deployment]
---

With blue/green deployment you run two copies of production. Blue is live, you deploy to green, check it, and move the traffic over. If something breaks, you move it back.

Both copies usually share one database, though. For a while, two versions of your code use the same tables, and if they disagree about a column, switching back won't save you.

I use this setup on AWS for [One Pro Suite](/work/one-pro-suite), an insurance quoting platform I architect. This is a general version of what matters in a Laravel app.

<!-- diagram:blue-green-release -->

## The order of a release

1. Build one artifact, with its dependencies and compiled assets, and never change it again.
2. Put it on the idle side.
3. Run the migrations.
4. Check the idle side's health.
5. Move the traffic.
6. Keep the old side running until you're confident.

Step 3 is where the trouble starts. The migration runs while the old version is still serving customers. So every migration has to work with the code that's live right now, as well as the code you're about to release.

## Expand first, contract later

Say you want to rename `phone` to `mobile_number`. The obvious migration is one line:

```php
$table->renameColumn('phone', 'mobile_number');
```

The moment it runs, the live version fails, because it still asks for `phone`. Switching back won't help either, since the old code needs a column that's gone.

Split it into releases that are each safe alone.

**Release 1: expand.** Add the new column and leave the old one. Write to both, and read from the old one.

```php
Schema::table('customers', function (Blueprint $table) {
    $table->string('mobile_number')->nullable();
});
```

**Between releases: backfill.** Copy the old values in small batches, from a command or a queued job. Keep it out of the migration, so a large table doesn't hold up the deployment.

```php
Customer::whereNull('mobile_number')
    ->whereNotNull('phone')
    ->chunkById(1000, function ($customers) {
        foreach ($customers as $customer) {
            Customer::whereKey($customer->id)
                ->whereNull('mobile_number')
                ->update(['mobile_number' => $customer->phone]);
        }
    });
```

**Release 2: switch.** Read from the new column, and keep writing to both. You can still roll back to release 1.

**Release 3: stop.** Stop writing to the old column.

**Release 4: contract.** Drop the old column, once you're sure you won't go back past release 3.

That's a lot of steps for one rename, which is a good reason to ask whether you need the rename. For adding a table or a nullable column, you only need the first step.

## Never roll back the database

This follows from the same rule. If each migration works with the previous version of the code, you can roll the code back and leave the database alone. You never run `migrate:rollback` in production, where a `down()` method can delete data that customers have just entered.

In the release itself, run:

```bash
php artisan migrate --force --isolated
```

`--force` skips the confirmation prompt. `--isolated` takes a lock, so two servers don't migrate at once. It only works if they share the same cache, on a driver that supports locks.

## Queues see both versions

It's easy to think only about web requests, but queues are shared too. A job added by the old version can be picked up by the new one, and the other way round.

Laravel stores a job as its class name and its properties. That gives you a few rules:

- Don't rename or delete a job class while old jobs might still be waiting.
- When you add a property to a job, expect old jobs to arrive without it set.
- Pass IDs instead of large objects, so there's less to disagree about.

Workers also keep the code they started with, so restart them on each release. One thing to watch: `queue:restart` sends its signal through the cache. If blue and green share a cache, it restarts the workers on both sides.

## Share what users would notice

The two sides need the same `APP_KEY`, or everyone is logged out when you switch. Sessions and the cache should live in Redis or the database, not on one server's disk. Uploads belong in S3, for the same reason.

Take care with cached objects. If the new version stores something under a key the old version also reads, change the key.

## Make the health check mean something

Laravel has a health route at `/up`. By default it only tells you the app started. A server can pass that check and still have the wrong database password.

Laravel fires an event when the route is called, so add your own checks there:

```php
use Illuminate\Foundation\Events\DiagnosingHealth;

Event::listen(function (DiagnosingHealth $event) {
    DB::connection()->getPdo();
    Cache::store()->get('health');
});
```

If either line throws, the route returns a 500, and the traffic stays where it is.

Keep outside services out of this check. If a payment provider has a bad minute, you don't want the load balancer to decide that all your servers are broken.

## Is it worth it?

You pay for a second set of servers, and you have to think about two versions at once. For a small app, a deployment that swaps a symlink gives you most of the benefit.

I'd keep the expand-and-contract habit even then, because a simple deployment also has a few seconds when old code meets a new table.

I'd pay for blue/green when an outage is expensive and releases are frequent. If you're weighing that up for your own product, [I'm happy to talk it through](/contact).
