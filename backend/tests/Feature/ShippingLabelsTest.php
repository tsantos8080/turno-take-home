<?php

namespace Tests\Feature;

use App\Models\ShippingLabel;
use App\Models\User;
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
            ->assertCreated()
            ->assertJsonPath('easypost_shipment_id', 'shp_test')
            ->json('id');

        Http::assertSent(fn (Request $request) => str_ends_with($request->url(), '/buy')
            && $request['rate']['id'] === 'rate_3');
        Http::assertSent(fn (Request $request) => str_ends_with($request->url(), '/label.png')
            && ! $request->hasHeader('Authorization'));

        $label = ShippingLabel::findOrFail($id);
        $this->assertSame($owner->id, $label->user_id);
        Storage::disk('local')->assertExists($label->file_path);
        $this->assertSame($image, Storage::disk('local')->get($label->file_path));
        $this->getJson('/api/labels')->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $id);
        $this->get("/api/labels/{$id}")->assertOk()->assertHeader('Content-Type', 'image/png');

        $this->actingAs(User::factory()->create());
        $this->getJson('/api/labels')->assertOk()->assertJsonPath('data', [])->assertJsonPath('next_page_url', null);
        $this->get("/api/labels/{$id}")->assertNotFound();
        Http::assertSentCount(3);
    }

    public function test_no_usps_rate_creates_no_history_entry(): void
    {
        Http::fake([
            'https://api.easypost.com/v2/shipments' => Http::response([
                'id' => 'shp_test', 'mode' => 'test', 'rates' => [],
            ]),
        ]);

        $this->actingAs(User::factory()->create())->postJson('/api/labels', $this->shipment())
            ->assertStatus(502)
            ->assertJsonPath('message', 'EasyPost returned no USPS rate. Check the addresses and parcel measurements.');

        $this->assertDatabaseCount('shipping_labels', 0);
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

        $this->actingAs(User::factory()->create())->postJson('/api/labels', $this->shipment())
            ->assertStatus(502)
            ->assertJsonPath('message', 'EasyPost did not return a test shipment. Use a test key.');

        Http::assertSentCount(1);
        $this->assertDatabaseCount('shipping_labels', 0);
    }

    public function test_malformed_rate_response_creates_no_history_entry(): void
    {
        Http::fake([
            'https://api.easypost.com/v2/shipments' => Http::response([
                'id' => 'shp_test', 'mode' => 'test', 'rates' => [null, 'invalid rate'],
            ]),
        ]);

        $this->actingAs(User::factory()->create())->postJson('/api/labels', $this->shipment())
            ->assertStatus(502)
            ->assertJsonPath('message', 'EasyPost returned no USPS rate. Check the addresses and parcel measurements.');

        $this->assertDatabaseCount('shipping_labels', 0);
        Http::assertSentCount(1);
    }

    public function test_failed_label_download_leaves_no_file_or_history_entry(): void
    {
        $disk = Storage::fake('local');
        $this->fakePurchasedLabel(Http::response('Unavailable', 503));

        $this->actingAs(User::factory()->create())->postJson('/api/labels', $this->shipment())
            ->assertStatus(502)
            ->assertJsonPath('message', 'EasyPost did not return a printable PNG label.');

        $this->assertDatabaseCount('shipping_labels', 0);
        $this->assertSame([], $disk->allFiles('labels'));
        Http::assertSentCount(3);
    }

    public function test_failed_database_write_removes_new_file_and_preserves_existing_label(): void
    {
        $owner = User::factory()->create();
        $disk = Storage::fake('local');
        $disk->put('labels/existing.png', 'existing label');
        $existing = ShippingLabel::create([
            'user_id' => $owner->id,
            'easypost_shipment_id' => 'shp_test',
            'file_path' => 'labels/existing.png',
        ]);
        $this->fakePurchasedLabel(Http::response("\x89PNG\r\n\x1a\nnew label"));

        $this->actingAs($owner)->postJson('/api/labels', $this->shipment())
            ->assertServerError()
            ->assertJsonPath('message', 'The label was issued but could not be saved. Check the server logs before trying again.');

        $this->assertDatabaseCount('shipping_labels', 1);
        $this->assertModelExists($existing);
        $this->assertSame(['labels/existing.png'], $disk->allFiles('labels'));
        $this->assertSame('existing label', $disk->get('labels/existing.png'));
        Http::assertSentCount(3);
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
