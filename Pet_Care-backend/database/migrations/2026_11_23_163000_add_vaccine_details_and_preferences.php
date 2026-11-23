<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('medical_records', function (Blueprint $table) {
            $table->string('vaccine_name', 150)->nullable();
        });
        Schema::table('notification_preferences', function (Blueprint $table) {
            $table->boolean('vaccination')->default(true);
        });
    }

    public function down(): void
    {
        Schema::table('medical_records', fn (Blueprint $table) => $table->dropColumn('vaccine_name'));
        Schema::table('notification_preferences', fn (Blueprint $table) => $table->dropColumn('vaccination'));
    }
};
