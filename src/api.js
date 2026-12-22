export async function api(path, body, method = body ? 'POST' : 'GET') {
  const response = await fetch('/api' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json', 'X-IncidentFlow': '1' } : {},
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 204) return null
  const result = await response
    .json()
    .catch(() => ({ message: 'The server did not respond. Try again.' }))
  if (!response.ok) throw Object.assign(new Error(result.message), { status: response.status })
  return result
}
