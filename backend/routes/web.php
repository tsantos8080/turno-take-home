<?php

use App\Http\Controllers\SessionController;
use App\Http\Controllers\ShippingLabelController;
use Illuminate\Support\Facades\Route;

Route::prefix('api')->group(function () {
    Route::get('/csrf', [SessionController::class, 'csrf']);
    Route::post('/login', [SessionController::class, 'store'])->middleware('throttle:10,1');

    Route::middleware('auth')->group(function () {
        Route::get('/session', [SessionController::class, 'show']);
        Route::post('/logout', [SessionController::class, 'destroy']);
        Route::get('/labels', [ShippingLabelController::class, 'index']);
        Route::post('/labels', [ShippingLabelController::class, 'store'])->middleware('throttle:10,1');
        Route::get('/labels/{id}', [ShippingLabelController::class, 'show'])->whereNumber('id');
    });
});
