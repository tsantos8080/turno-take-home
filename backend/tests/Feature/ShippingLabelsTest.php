<?php

namespace Tests\Feature;

use App\Jobs\GenerateShippingLabel;
use App\Models\ShippingLabel;
use App\Models\User;
use App\Services\EasyPost;
use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ShippingLabelsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['shipping.easypost_key' => 'fake-for-tests', 'shipping.label_disk' => 'local']);
        Http::preventStrayRequests();
    }

    public function test_valid_and_invalid_sign_in(): void
    {
        $user = User::factory()->create();

        $this->postJson('/api/login', ['email' => $user->email, 'password' => 'wrong'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');
        $this->assertGuest();

        $this->postJson('/api/login', ['email' => $user->email, 'password' => 'password'])
            ->assertOk()
            ->assertJsonPath('email', $user->email);
        $this->assertAuthenticatedAs($user);
        $this->postJson('/api/logout')->assertOk();
        $this->assertGuest();
    }

    public function test_guests_cannot_access_labels(): void
    {
        $this->getJson('/api/labels')->assertUnauthorized();
        $this->postJson('/api/labels')->assertUnauthorized();
        $this->get('/api/labels/1')->assertUnauthorized();
    }

    public function test_history_paginates_only_the_owners_labels_without_a_count_query(): void
    {
        $owner = User::factory()->create();
        $other = User::factory()->create();
        $ids = [];

        foreach (range(1, 21) as $number) {
            $ids[] = ShippingLabel::create([
                'user_id' => $owner->id,
                'easypost_shipment_id' => "shp_owner_{$number}",
                'file_path' => 'labels/owner.png',
            ])->id;
            ShippingLabel::create([
                'user_id' => $other->id,
                'easypost_shipment_id' => "shp_other_{$number}",
                'file_path' => 'labels/other.png',
            ]);
        }

        $this->actingAs($owner);
        DB::enableQueryLog();

        try {
            $firstPage = $this->getJson('/api/labels')
                ->assertOk()
                ->assertHeader('Cache-Control', 'no-store, private')
                ->assertJsonPath('current_page', 1)
                ->assertJsonPath('per_page', 20)
                ->assertJsonPath('prev_page_url', null)
                ->assertJsonPath('next_page_url', url('/api/labels?page=2'));

            $this->assertSame(array_slice(array_reverse($ids), 0, 20), array_column($firstPage->json('data'), 'id'));

            $this->getJson($firstPage->json('next_page_url'))
                ->assertOk()
                ->assertJsonPath('current_page', 2)
                ->assertJsonPath('prev_page_url', url('/api/labels?page=1'))
                ->assertJsonPath('next_page_url', null)
                ->assertJsonCount(1, 'data')
                ->assertJsonPath('data.0.id', $ids[0]);

            $this->getJson('/api/labels?page=0')
                ->assertOk()
                ->assertJsonPath('current_page', 1)
                ->assertJsonPath('data.0.id', $ids[20]);

            $this->getJson('/api/labels?page=3')
                ->assertOk()
                ->assertJsonPath('current_page', 3)
                ->assertJsonPath('data', [])
                ->assertJsonPath('next_page_url', null);

            foreach (DB::getQueryLog() as $query) {
                $this->assertDoesNotMatchRegularExpression('/\bcount\s*\(/i', $query['query']);
            }
        } finally {
            DB::disableQueryLog();
        }
    }

    public function test_invalid_addresses_and_measurements_are_rejected_before_calling_easypost(): void
    {
        Http::fake();
        $shipment = $this->shipment();
        $shipment['from_address']['country'] = 'CA';
        $shipment['to_address']['country'] = 'CA';
        $shipment['parcel']['weight'] = 0;

        $this->actingAs(User::factory()->create())
            ->postJson('/api/labels', $shipment)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['from_address.country', 'to_address.country', 'parcel.weight']);

        Http::assertNothingSent();
    }

    public function test_issued_label_is_saved_and_only_its_owner_can_reopen_it(): void
    {
        $image = "\x89PNG\r\n\x1a\nfixture";
        Storage::fake('local');
        Http::fake([
            'https://api.easypost.com/v2/shipments' => Http::response([
                'id' => 'shp_test', 'mode' => 'test', 'rates' => [
                    null,
                    ['carrier' => 'USPS', 'id' => 'rate_1', 'rate' => '10.00'],
                    ['carrier' => 'UPS', 'id' => 'rate_2', 'rate' => '1.00'],
                    ['carrier' => 'USPS', 'id' => 'rate_3', 'rate' => '5.00'],
                ],
            ]),
            'https://api.easypost.com/v2/shipments/shp_test/buy' => Http::response([
                'postage_label' => ['label_url' => 'https://easypost-files.s3.us-west-2.amazonaws.com/label.png'],
            ]),
            'https://easypost-files.s3.us-west-2.amazonaws.com/label.png' => Http::response($image),
        ]);

        $owner = User::factory()->create();
        $id = $this->actingAs($owner)->postJson('/api/labels', $this->shipment())
            ->assertAccepted()
            ->assertJsonPath('status', 'pending')
            ->assertJsonPath('easypost_shipment_id', null)
            ->json('id');

        Http::assertNothingSent();
        $this->assertDatabaseCount('jobs', 1);
        $payload = DB::table('jobs')->value('payload');
        $this->assertStringNotContainsString('417 Montgomery St', $payload);
        $this->assertStringNotContainsString('417 Montgomery St', DB::table('shipping_labels')->value('shipment_details'));
        $this->getJson('/api/labels')->assertJsonPath('data.0.status', 'pending')
            ->assertJsonMissingPath('data.0.shipment_details');
        $this->get("/api/labels/{$id}")->assertNotFound();

        $this->actingAs(User::factory()->create());
        $this->getJson('/api/labels')->assertJsonPath('data', []);
        $this->get("/api/labels/{$id}")->assertNotFound();

        $this->actingAs($owner);
        $this->runLabelWorker();

        Http::assertSent(fn (Request $request) => str_ends_with($request->url(), '/buy')
            && $request['rate']['id'] === 'rate_3');
        Http::assertSent(fn (Request $request) => str_ends_with($request->url(), '/label.png')
            && ! $request->hasHeader('Authorization'));

        $label = ShippingLabel::findOrFail($id);
        $this->assertSame($owner->id, $label->user_id);
        $this->assertSame('ready', $label->status);
        $this->assertSame('shp_test', $label->easypost_shipment_id);
        $this->assertNull($label->shipment_details);
        $this->assertDatabaseCount('jobs', 0);
        (new GenerateShippingLabel($id))->handle(app(EasyPost::class));
        (new GenerateShippingLabel($id))->failed(null);
        $this->assertSame('ready', $label->fresh()->status);
        Storage::disk('local')->assertExists($label->file_path);
        $this->assertSame($image, Storage::disk('local')->get($label->file_path));
        $this->getJson('/api/labels')->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $id);
        $this->get("/api/labels/{$id}")->assertOk()->assertHeader('Content-Type', 'image/png');

        $this->actingAs(User::factory()->create());
        $this->getJson('/api/labels')->assertOk()->assertJsonPath('data', [])->assertJsonPath('next_page_url', null);
        $this->get("/api/labels/{$id}")->assertNotFound();
        Http::assertSentCount(3);
    }

    public function test_enqueue_failure_rolls_back_pending_request(): void
    {
        DB::statement("CREATE TEMP TRIGGER reject_label_job BEFORE INSERT ON jobs BEGIN SELECT RAISE(ABORT, 'fixture enqueue failure'); END");
        try {
            $this->actingAs(User::factory()->create())->postJson('/api/labels', $this->shipment())
                ->assertServerError();
            $this->assertDatabaseCount('shipping_labels', 0);
            $this->assertDatabaseCount('jobs', 0);
        } finally {
            DB::statement('DROP TRIGGER reject_label_job');
        }
    }

    public function test_no_usps_rate_keeps_the_failed_request_and_shipment_reference(): void
    {
        Http::fake([
            'https://api.easypost.com/v2/shipments' => Http::response([
                'id' => 'shp_test', 'mode' => 'test', 'rates' => [null, 'invalid rate'],
            ]),
        ]);

        $this->actingAs(User::factory()->create())->postJson('/api/labels', $this->shipment())->assertAccepted();
        $this->runLabelWorker();

        $this->getJson('/api/labels')
            ->assertJsonPath('data.0.status', 'failed')
            ->assertJsonPath('data.0.easypost_shipment_id', 'shp_test')
            ->assertJsonPath('data.0.error_message', 'EasyPost returned no USPS rate. Check the addresses and parcel measurements.');
        Http::assertSentCount(1);
    }

    public function test_production_shipments_are_never_purchased(): void
    {
        Http::fake([
            'https://api.easypost.com/v2/shipments' => Http::response([
                'id' => 'shp_live', 'mode' => 'production',
                'rates' => [['carrier' => 'USPS', 'id' => 'rate_1', 'rate' => '4.00']],
            ]),
        ]);

        $this->actingAs(User::factory()->create())->postJson('/api/labels', $this->shipment())->assertAccepted();
        $this->runLabelWorker();

        $this->getJson('/api/labels')->assertJsonPath('data.0.status', 'failed')
            ->assertJsonPath('data.0.error_message', 'EasyPost did not return a test shipment. Use a test key.');
        Http::assertSentCount(1);
    }

    public function test_failed_download_keeps_failed_request_with_no_printable_file(): void
    {
        $disk = Storage::fake('local');
        $this->fakePurchasedLabel(Http::response('Unavailable', 503));

        $id = $this->actingAs(User::factory()->create())->postJson('/api/labels', $this->shipment())->assertAccepted()->json('id');
        $this->runLabelWorker();

        $this->getJson('/api/labels')
            ->assertJsonPath('data.0.status', 'failed')
            ->assertJsonPath('data.0.easypost_shipment_id', 'shp_test');
        $this->get("/api/labels/{$id}")->assertNotFound();
        $this->actingAs(User::factory()->create())->getJson('/api/labels')->assertJsonPath('data', []);
        $this->assertSame([], $disk->allFiles('labels'));
        Http::assertSentCount(3);
    }

    public function test_failed_database_write_removes_the_new_file(): void
    {
        $disk = Storage::fake('local');
        $this->fakePurchasedLabel(Http::response("\x89PNG\r\n\x1a\nfixture"));

        DB::statement("CREATE TEMP TRIGGER reject_ready_label BEFORE UPDATE ON shipping_labels WHEN NEW.status = 'ready' BEGIN SELECT RAISE(ABORT, 'fixture persistence failure'); END");
        try {
            $id = $this->actingAs(User::factory()->create())->postJson('/api/labels', $this->shipment())->assertAccepted()->json('id');
            $this->runLabelWorker();
            $this->get("/api/labels/{$id}")->assertNotFound();
            $this->getJson('/api/labels')->assertJsonPath('data.0.status', 'failed')
                ->assertJsonPath('data.0.easypost_shipment_id', 'shp_test');
            $this->assertSame([], $disk->allFiles('labels'));
        } finally {
            DB::statement('DROP TRIGGER reject_ready_label');
        }
    }

    public function test_purchase_timeout_does_not_allow_another_buy(): void
    {
        Http::fake([
            'https://api.easypost.com/v2/shipments' => Http::response([
                'id' => 'shp_test', 'mode' => 'test',
                'rates' => [['carrier' => 'USPS', 'id' => 'rate_test', 'rate' => '5.00']],
            ]),
            'https://api.easypost.com/v2/shipments/shp_test/buy' => Http::failedConnection(),
        ]);

        $id = $this->actingAs(User::factory()->create())->postJson('/api/labels', $this->shipment())->assertAccepted()->json('id');
        $this->runLabelWorker();
        (new GenerateShippingLabel($id))->handle(app(EasyPost::class));

        $this->getJson('/api/labels')->assertJsonPath('data.0.status', 'failed')
            ->assertJsonPath('data.0.easypost_shipment_id', 'shp_test');
        $this->assertNotNull(ShippingLabel::findOrFail($id)->purchase_attempted_at);
        Http::assertSentCount(2);
    }

    public function test_abandoned_job_is_marked_failed_when_redelivered_after_its_attempt_limit(): void
    {
        Http::fake();
        $id = $this->actingAs(User::factory()->create())->postJson('/api/labels', $this->shipment())
            ->assertAccepted()->json('id');

        ShippingLabel::whereKey($id)->update([
            'easypost_shipment_id' => 'shp_test',
            'purchase_attempted_at' => now()->subMinutes(3),
        ]);
        DB::table('jobs')->update(['attempts' => 1, 'reserved_at' => now()->subMinutes(3)->timestamp]);

        $this->runLabelWorker();

        $this->getJson('/api/labels')->assertJsonPath('data.0.status', 'failed')
            ->assertJsonPath('data.0.easypost_shipment_id', 'shp_test');
        Http::assertNothingSent();
        $this->assertDatabaseCount('jobs', 0);
    }

    public function test_overlapping_workers_only_buy_the_shipment_claimed_first(): void
    {
        Storage::fake('local');
        $id = $this->actingAs(User::factory()->create())->postJson('/api/labels', $this->shipment())
            ->assertAccepted()->json('id');
        $preparations = 0;
        $purchases = 0;
        $url = 'https://easypost-files.s3.us-west-2.amazonaws.com/label.png';

        Http::fake(function (Request $request) use ($id, $url, &$preparations, &$purchases) {
            if (str_ends_with($request->url(), '/shipments')) {
                $shipmentNumber = ++$preparations;

                if ($shipmentNumber === 1) {
                    (new GenerateShippingLabel($id))->handle(app(EasyPost::class));
                }

                return Http::response([
                    'id' => "shp_fixture{$shipmentNumber}", 'mode' => 'test',
                    'rates' => [['carrier' => 'USPS', 'id' => 'rate_test', 'rate' => '5.00']],
                ]);
            }

            if (str_ends_with($request->url(), '/buy')) {
                $purchases++;
                $this->assertStringContainsString('shp_fixture2', $request->url());

                return Http::response(['postage_label' => ['label_url' => $url]]);
            }

            return Http::response("\x89PNG\r\n\x1a\nfixture");
        });

        $this->runLabelWorker();

        $this->assertSame(2, $preparations);
        $this->assertSame(1, $purchases);
        $this->getJson('/api/labels')->assertJsonPath('data.0.status', 'ready')
            ->assertJsonPath('data.0.easypost_shipment_id', 'shp_fixture2');
    }

    public function test_migration_preserves_a_preexisting_printable_label(): void
    {
        $migration = require database_path('migrations/2026_12_07_000001_add_issuance_status_to_shipping_labels_table.php');
        $migration->down();

        $owner = User::factory()->create();
        $id = DB::table('shipping_labels')->insertGetId([
            'user_id' => $owner->id,
            'easypost_shipment_id' => 'shp_existing',
            'file_path' => 'labels/existing.png',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $migration->up();

        Storage::fake('local')->put('labels/existing.png', 'fixture');
        $this->actingAs($owner)->getJson('/api/labels')->assertJsonPath('data.0.status', 'ready');
        $this->get("/api/labels/{$id}")->assertOk()->assertHeader('Content-Type', 'image/png');
    }

    private function runLabelWorker(): void
    {
        $this->artisan('queue:work', ['connection' => 'database', '--once' => true])->assertSuccessful();
    }

    private function fakePurchasedLabel(PromiseInterface $download): void
    {
        $file = 'https://easypost-files.s3.us-west-2.amazonaws.com/label.png';

        Http::fake([
            'https://api.easypost.com/v2/shipments' => Http::response([
                'id' => 'shp_test', 'mode' => 'test',
                'rates' => [['carrier' => 'USPS', 'id' => 'rate_test', 'rate' => '5.00']],
            ]),
            'https://api.easypost.com/v2/shipments/shp_test/buy' => Http::response([
                'postage_label' => ['label_url' => $file],
            ]),
            $file => $download,
        ]);
    }

    private function shipment(): array
    {
        $address = [
            'name' => 'Test Recipient',
            'street1' => '417 Montgomery St',
            'city' => 'San Francisco',
            'state' => 'CA',
            'zip' => '94104',
            'country' => 'US',
        ];

        return [
            'from_address' => $address,
            'to_address' => $address,
            'parcel' => ['weight' => 8, 'length' => 8, 'width' => 6, 'height' => 2],
        ];
    }
}
