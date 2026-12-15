// Posts the prototype lab links of a pull request's Vercel preview as one PR
// comment, so a reviewer can open /lab/<name> straight from the PR.
//
// Run by .github/workflows/lab-links.yml through actions/github-script. To try
// it by hand (prints the comment, writes nothing):
//
//   GITHUB_TOKEN=$(gh auth token) node scripts/lab-preview-links.mjs <owner/repo> <pr>
//
// Where the preview URL comes from: this repo's Vercel integration does not
// create GitHub deployments; it sets a "Vercel" commit status (whose link is the
// Vercel dashboard, not the site) and posts a bot comment. That comment starts
// with a hidden `[vc]: #<hash>:<base64 JSON>` line, and the JSON holds
// `projects[].previewUrl`: the branch's preview alias
// (math-me-git-<branch>-<team>.vercel.app). The alias always serves the
// branch's latest ready build, so the links stay right after every push.

const MARK = '<!-- lab-preview-links -->'
const PROTO = /^src\/lab\/([^/]+)\.proto\.tsx$/

/** All pages of a list endpoint (100 per page; `--paginate`-style stops are avoided). */
async function all(github, route, params) {
  const out = []
  for (let page = 1; page <= 30; page++) {
    const { data } = await github.request(route, { ...params, per_page: 100, page })
    out.push(...data)
    if (data.length < 100) break
  }
  return out
}

/** The preview host from Vercel's bot comment, or null if it has not posted one yet. */
export function previewHost(comments) {
  for (const c of comments) {
    if (c.user?.login !== 'vercel[bot]') continue
    const m = /^\[vc\]: #[^:]*:([A-Za-z0-9+/=]+)/.exec(c.body ?? '')
    if (!m) continue
    try {
      const meta = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'))
      const url = meta.projects?.find(p => p.previewUrl)?.previewUrl
      if (url) return url.replace(/^https?:\/\//, '').replace(/\/+$/, '')
    } catch { /* not the metadata we know; try the next comment */ }
  }
  return null
}

/** Prototype names a PR adds or changes (a removed prototype has nothing to open). */
export function protoNames(files) {
  return [...new Set(files
    .filter(f => f.status !== 'removed')
    .map(f => PROTO.exec(f.filename)?.[1])
    .filter(Boolean))].sort()
}

export function commentBody(host, names) {
  const base = `https://${host}`
  return [
    MARK,
    '### 🧪 Prototype lab',
    '',
    'Open the prototypes in this PR on its Vercel preview:',
    '',
    '| Prototype | Preview |',
    '| :--- | :--- |',
    ...names.map(n => `| \`${n}\` | [/lab/${n}](${base}/lab/${n}) |`),
    '',
    `All prototypes: [/lab](${base}/lab). The links follow the branch, so they show the latest ready build after each push.`,
  ].join('\n')
}

/**
 * Creates, updates or retires the lab-links comment on one PR.
 * `github` is an Octokit (github-script's) or anything with the same `request`.
 */
export default async function labPreviewLinks({ github, owner, repo, pr, log = console.log, dryRun = false }) {
  const files = await all(github, 'GET /repos/{owner}/{repo}/pulls/{pull_number}/files', { owner, repo, pull_number: pr })
  const names = protoNames(files)
  const comments = await all(github, 'GET /repos/{owner}/{repo}/issues/{issue_number}/comments', { owner, repo, issue_number: pr })
  const mine = comments.find(c => c.user?.type === 'Bot' && c.body?.includes(MARK))

  let body
  if (names.length === 0) {
    if (!mine) return log(`#${pr}: no prototypes, nothing to post`)
    body = `${MARK}\n### 🧪 Prototype lab\n\nThis PR no longer adds or changes a prototype.`
  } else {
    const host = previewHost(comments)
    if (!host) return log(`#${pr}: Vercel has not posted its preview yet; the next Vercel status will run this again`)
    body = commentBody(host, names)
  }

  if (mine?.body === body) return log(`#${pr}: comment is up to date`)
  if (dryRun) return log(`#${pr}: would ${mine ? 'update' : 'create'} this comment:\n\n${body}`)
  if (mine) {
    await github.request('PATCH /repos/{owner}/{repo}/issues/comments/{comment_id}', { owner, repo, comment_id: mine.id, body })
    log(`#${pr}: updated the lab links comment`)
  } else {
    await github.request('POST /repos/{owner}/{repo}/issues/{issue_number}/comments', { owner, repo, issue_number: pr, body })
    log(`#${pr}: posted the lab links comment`)
  }
}

// Dry run from the command line, with a tiny fetch-based stand-in for Octokit.
if (import.meta.url === `file://${process.argv[1]}`) {
  const [slug, pr] = process.argv.slice(2)
  const [owner, repo] = (slug ?? '').split('/')
  if (!owner || !repo || !pr || !process.env.GITHUB_TOKEN) {
    console.error('usage: GITHUB_TOKEN=... node scripts/lab-preview-links.mjs <owner/repo> <pr>')
    process.exit(1)
  }
  const github = {
    async request(route, params) {
      const [method, path] = route.split(' ')
      const used = new Set()
      const url = new URL('https://api.github.com' + path.replace(/\{(\w+)\}/g, (_, k) => (used.add(k), encodeURIComponent(params[k]))))
      for (const [k, v] of Object.entries(params)) if (!used.has(k)) url.searchParams.set(k, v)
      if (method !== 'GET') throw new Error('dry run: refusing ' + route)
      const res = await fetch(url, { headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json' } })
      if (!res.ok) throw new Error(`${route}: ${res.status} ${await res.text()}`)
      return { data: await res.json() }
    },
  }
  await labPreviewLinks({ github, owner, repo, pr: Number(pr), dryRun: true })
}
