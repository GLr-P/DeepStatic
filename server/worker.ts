// What Cloudflare runs. A Worker may export nothing but handlers, so everything else is in api.ts.
import { handle, type Env } from './api'

export default { fetch: (req: Request, env: Env) => handle(req, env) }
