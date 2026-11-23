<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pets', function (Blueprint $table) {
            $table->unsignedSmallInteger('birth_year')->nullable();
            $table->string('sex', 10)->nullable();
            $table->string('color', 100)->nullable();
            $table->string('microchip_number', 100)->nullable();
            $table->boolean('sterilized')->nullable();
        });

        DB::table('pets')->whereNotNull('birthdate')->orderBy('id')->chunkById(500, function ($pets) {
            foreach ($pets as $pet) {
                DB::table('pets')->where('id', $pet->id)->update(['birth_year' => (int) substr($pet->birthdate, 0, 4)]);
            }
        });
    }

    public function down(): void
    {
        Schema::table('pets', fn (Blueprint $table) => $table->dropColumn(['birth_year', 'sex', 'color', 'microchip_number', 'sterilized']));
    }
};
