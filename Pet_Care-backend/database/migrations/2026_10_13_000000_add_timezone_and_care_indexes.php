<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('timezone', 64)->nullable();
        });

        Schema::table('care_tasks', function (Blueprint $table) {
            $table->index(['pet_id', 'type', 'due_at'], 'care_tasks_pet_type_due_index');
        });
    }

    public function down(): void
    {
        Schema::table('care_tasks', function (Blueprint $table) {
            $table->dropIndex('care_tasks_pet_type_due_index');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('timezone');
        });
    }
};
