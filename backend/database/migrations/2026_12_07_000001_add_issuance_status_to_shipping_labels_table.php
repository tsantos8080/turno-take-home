<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('shipping_labels', function (Blueprint $table) {
            $table->string('easypost_shipment_id')->nullable()->change();
            $table->string('file_path')->nullable()->change();
            $table->string('status')->default('ready');
            $table->text('shipment_details')->nullable();
            $table->timestamp('purchase_attempted_at')->nullable();
            $table->string('error_message')->nullable();
        });
    }

    public function down(): void
    {
        if (DB::table('shipping_labels')->whereNull('easypost_shipment_id')->orWhereNull('file_path')->exists()) {
            throw new LogicException('Resolve incomplete label requests before rolling back asynchronous issuance.');
        }

        Schema::table('shipping_labels', function (Blueprint $table) {
            $table->string('easypost_shipment_id')->nullable(false)->change();
            $table->string('file_path')->nullable(false)->change();
            $table->dropColumn(['status', 'shipment_details', 'purchase_attempted_at', 'error_message']);
        });
    }
};
