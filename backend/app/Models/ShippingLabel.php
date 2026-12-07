<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShippingLabel extends Model
{
    protected $fillable = ['user_id', 'easypost_shipment_id', 'file_path'];
}
