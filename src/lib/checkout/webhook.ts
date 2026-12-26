/** Deu errado do nosso lado ou no provedor: 503 faz ele mandar o aviso de novo. */
export async function responderWebhook(fazer: () => Promise<unknown> | null) {
  try {
    await fazer();
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[webhook]", e instanceof Error ? e.message : e);
    return Response.json({ ok: false }, { status: 503 });
  }
}
