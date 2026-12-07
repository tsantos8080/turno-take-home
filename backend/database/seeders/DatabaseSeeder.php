<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use RuntimeException;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing') || strlen((string) config('shipping.demo_password')) < 12) {
            throw new RuntimeException('Set a local DEMO_ACCOUNT_PASSWORD with at least 12 characters before seeding.');
        }

        foreach (['one', 'two'] as $suffix) {
            User::updateOrCreate(['email' => "reviewer.{$suffix}@example.com"], [
                'name' => 'Reviewer '.ucfirst($suffix),
                'password' => config('shipping.demo_password'),
            ]);
        }
    }
}
