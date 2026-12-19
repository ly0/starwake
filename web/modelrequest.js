// A transient failure at login must not strand a nearby ship on its
// procedural placeholder. Keep retries inside the shared promise, including
// decoding, so a fleet of identical hulls only requests one copy.
export async function retryModel(operation) {
  const backoff = [350, 1450]
  for (let i = 0; ; i++) {
    try {
      return await operation(i)
    } catch (error) {
      if (i === backoff.length) throw error
      await new Promise((resume) => setTimeout(resume, backoff[i]))
    }
  }
}

export function modelRequest(url, decode) {
  return retryModel(async (attempt) => {
    const response = await fetch(url, {
      cache: attempt ? 'reload' : 'default',
      signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) throw Error('Model HTTP ' + response.status)
    return decode(response)
  })
}
