import { createJunimoHost } from './host.js'

/* the host half only needs the HTTP carrier; llm / sessionQuery / tools are all
   reached lazily through ctx.get() so a missing one degrades instead of crashing */
export const inject = ['webServer']

/**
 * Junimo Pet — host half.
 *
 * The pet itself is drawn by the browser half (client.js). This side exists for
 * the three things the browser cannot do on its own:
 *
 *  - read a finished session and ask the model the user already selected for a
 *    one-line recap ("what just happened?")
 *  - carry `junimo_emote` tool calls to the pet that is on screen
 *  - expose those over ctx.webServer under /api/junimo-pet
 */
export function apply(ctx, config) {
  const host = createJunimoHost(ctx, config || {})

  ctx.effect(() => {
    const disposers = []

    disposers.push(ctx.webServer.register(host.route))

    try {
      const off = host.registerTools()
      if (off) disposers.push(off)
    } catch (error) {
      console.warn('[junimo-pet] tool registration skipped:', error && error.message)
    }

    return () => {
      for (const dispose of disposers) {
        try {
          dispose()
        } catch {
          /* ignore */
        }
      }
    }
  })
}
