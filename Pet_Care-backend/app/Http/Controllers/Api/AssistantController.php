<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AssistantMessageRequest;
use App\Models\AssistantConversation;
use App\Models\AssistantMessage;
use App\Services\Assistant\AssistantService;
use App\Services\Assistant\LlmUnavailableException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class AssistantController extends Controller
{
    /**
     * Store
     *
     * Verified email required. Household context is scoped to the signed-in user. Write tools require explicit confirmation and revalidate resource access with Policies.
     *
     * @group Paw AI
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function store(AssistantMessageRequest $request, AssistantService $assistant): JsonResponse
    {
        $data = $request->validated();
        abort_if(blank($data['text'] ?? null) && empty($data['confirm']), 422, 'Send a message or a confirmation.');

        try {
            return response()->json($assistant->respond(
                $request->user(), $data['text'] ?? null, $data['conversation_id'] ?? null, $data['confirm'] ?? null,
            ));
        } catch (LlmUnavailableException $e) {
            Log::warning('assistant.unavailable', ['user_id' => $request->user()->id, 'error' => $e->getMessage()]);

            return response()->json([
                'message' => 'Paw is taking a quick nap. Please try again in a moment.',
                'code' => 'assistant_unavailable',
            ], 503);
        }
    }

    /**
     * Index
     *
     * Only conversations owned by the signed-in user.
     *
     * @group Paw AI
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function index(Request $request): JsonResponse
    {
        $household = $request->user()->activeHousehold() ?? abort(409, 'No household found.');

        return response()->json($request->user()->assistantConversations()
            ->where('household_id', $household->id)
            ->select('assistant_conversations.*')
            ->addSelect(['preview' => AssistantMessage::select('content')
                ->whereColumn('assistant_conversation_id', 'assistant_conversations.id')
                ->where('role', 'user')->orderBy('id')->limit(1)])
            ->withMax('messages', 'created_at')
            ->orderByDesc('messages_max_created_at')->orderByDesc('id')
            ->limit(50)->get()
            ->map(fn ($c) => [
                'id' => $c->id,
                'preview' => $c->preview ?? 'New chat',
                'updated_at' => $c->updated_at->toIso8601String(),
            ]));
    }

    /**
     * Show
     *
     * Only conversations owned by the signed-in user.
     *
     * @group Paw AI
     * @authenticated
     * @response 401 {"message":"Unauthenticated."}
     * @response 403 {"message":"Forbidden."}
     */
    public function show(Request $request, AssistantConversation $conversation): JsonResponse
    {
        abort_unless($conversation->user_id === $request->user()->id, 403);

        return response()->json([
            'id' => $conversation->id,
            'messages' => $conversation->messages()->whereIn('role', ['user', 'assistant'])->orderBy('id')->get()
                ->map(fn ($m) => [
                    'role' => $m->role,
                    'text' => $m->content,
                    'actions' => $m->payload ?? [],
                    'created_at' => $m->created_at->toIso8601String(),
                ]),
        ]);
    }
}
