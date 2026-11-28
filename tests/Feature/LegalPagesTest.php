<?php

namespace Tests\Feature;

use Tests\TestCase;

class LegalPagesTest extends TestCase
{
    public function test_privacy_policy_is_public_and_names_the_operator(): void
    {
        $this->get('/legal/privacy')
            ->assertOk()
            ->assertSee('Политика конфиденциальности')
            ->assertSee(config('legal.operator.name'))
            ->assertSee(config('legal.operator.inn'))
            ->assertSee(config('legal.operator.ogrn'))
            ->assertSee(config('legal.operator.email'))
            ->assertSee(config('legal.revision_date'));
    }
}
