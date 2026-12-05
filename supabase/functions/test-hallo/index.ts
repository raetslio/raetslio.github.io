// Test-Funktion für den Deploy-Workflow. Für nichts nötig, kann später gelöscht werden.
Deno.serve(() => new Response('Hallo, der automatische Deploy funktioniert!', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));
