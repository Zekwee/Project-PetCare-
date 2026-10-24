<?php

test('the api health endpoint returns the application status', function () {
    $response = $this->getJson('/api/health');

    $response->assertOk()
        ->assertJson(['status' => 'ok'])
        ->assertJsonStructure(['status', 'service', 'timestamp']);
});
