<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_achievements', function (Blueprint $table) {
            $table->index('household_id');
            $table->dropUnique(['household_id', 'achievement_id']);
            $table->unique(['household_id', 'user_id', 'achievement_id']);
        });
    }

    public function down(): void
    {
        Schema::table('user_achievements', function (Blueprint $table) {
            $table->dropUnique(['household_id', 'user_id', 'achievement_id']);
            $table->unique(['household_id', 'achievement_id']);
            $table->dropIndex(['household_id']);
        });
    }
};
