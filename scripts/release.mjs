import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const { repository, version } = JSON.parse(readFileSync('package.json', 'utf8'))
const repo = new URL(repository.url).pathname.slice(1).replace(/\.git$/, '')
const tag = `v${version}`
const tagRef = `refs/tags/${tag}`

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

function notes(file) {
  const sections = readFileSync(file, 'utf8').split(/^## /m)
  const section = sections.find((part) => part.startsWith(`${version}\n`))
  if (!section) throw new Error(`Missing ${version} in ${file}`)
  return section.slice(version.length).trim()
}

function githubToken() {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN
  if (token) return token

  try {
    const credentials = execFileSync('git', ['credential', 'fill'], {
      input: `url=https://github.com/${repo}.git\n\n`,
      encoding: 'utf8',
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    return credentials.match(/^password=(.+)$/m)?.[1]
  } catch {
    return undefined
  }
}

async function github(path, token, { body, allowMissing = false } = {}) {
  const response = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  if (allowMissing && response.status === 404) return undefined
  const payload = await response.json()
  if (!response.ok) throw new Error(`GitHub returned ${response.status}: ${payload.message}`)
  return payload
}

async function release() {
  if (git('status', '--porcelain')) throw new Error('Commit release changes before publishing')
  const commit = git('rev-parse', 'HEAD')
  const body = [
    '## English',
    notes('CHANGELOG.md'),
    'CI passed for the release commit.',
    '## Русский',
    notes('CHANGELOG.ru.md'),
    'CI для релизного коммита прошёл.',
  ].join('\n\n')

  const token = githubToken()
  if (!token) throw new Error('Configure GitHub credentials or set GH_TOKEN')
  const query = new URLSearchParams({ branch: 'main', event: 'push', head_sha: commit, per_page: '1' })
  const { workflow_runs: [run] } = await github(`actions/workflows/ci.yml/runs?${query}`, token)
  if (run?.conclusion !== 'success') throw new Error('CI must pass for this commit on main')
  const published = await github(`releases/tags/${tag}`, token, { allowMissing: true })

  const localTag = git('tag', '--list', tag)
  if (localTag && git('rev-parse', `${tagRef}^{commit}`) !== commit) {
    throw new Error(`Local tag ${tag} points to another commit`)
  }
  const remoteTags = new Map(
    git('ls-remote', 'origin', tagRef, `${tagRef}^{}`).split('\n').filter(Boolean)
      .map((line) => line.split('\t').reverse()),
  )
  const remoteCommit = remoteTags.get(`${tagRef}^{}`) ?? remoteTags.get(tagRef)
  if (remoteCommit && remoteCommit !== commit) throw new Error(`Remote tag ${tag} points to another commit`)

  execFileSync('npm', ['run', 'build'], { stdio: 'inherit' })
  execFileSync('npm', ['exec', '--', 'changeset', 'publish', '--no-git-tag'], { stdio: 'inherit' })

  if (!localTag && !remoteCommit) git('tag', '-a', tag, '-m', tag)
  if (!remoteCommit) execFileSync('git', ['push', 'origin', tagRef], { stdio: 'inherit' })

  const result = published ?? await github('releases', token, {
    body: { tag_name: tag, name: tag, body },
  })
  console.log(result.html_url)
}

release().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
