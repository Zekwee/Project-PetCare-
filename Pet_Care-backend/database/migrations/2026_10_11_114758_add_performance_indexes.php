<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('care_tasks', function (Blueprint $table) {
            $table->index(['pet_id', 'due_at'], 'care_tasks_pet_due_index');
            $table->index(['pet_id', 'completed_at'], 'care_tasks_pet_completed_index');
        });

        Schema::table('medical_records', function (Blueprint $table) {
            $table->index(['pet_id', 'next_due_date'], 'medical_records_pet_next_due_index');
        });

        Schema::table('xp_events', function (Blueprint $table) {
            $table->index(['household_id', 'created_at'], 'xp_events_household_created_index');
        });
    }

    public function down(): void
    {
        Schema::table('care_tasks', function (Blueprint $table) {
            $table->dropIndex('care_tasks_pet_due_index');
            $table->dropIndex('care_tasks_pet_completed_index');
        });

        Schema::table('medical_records', function (Blueprint $table) {
            $table->dropIndex('medical_records_pet_next_due_index');
        });

        Schema::table('xp_events', function (Blueprint $table) {
            $table->dropIndex('xp_events_household_created_index');
        });
    }
};
