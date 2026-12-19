import { strictEqual } from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'astro/zod'

interface OxlintFixture {
	filename: string
	rules: readonly string[]
	code?: string
	fix?: boolean
	sibling?: string
	link?: string
}

const plugin = fileURLToPath(new URL('../mnigos.plugin.mts', import.meta.url))
const executable = fileURLToPath(
	new URL('../../../node_modules/oxlint/bin/oxlint', import.meta.url)
)
const outputSchema = z.object({
	diagnostics: z.array(z.object({ code: z.string(), message: z.string() })),
	number_of_files: z.number(),
})

/** Returns the installed oxlint CLI's status, diagnostics and fixture source. RuleTester does not run under Bun. */
export function runOxlintFixture({
	filename,
	rules,
	code = filename.endsWith('.astro')
		? '---\nexport {}\n---\n<p />'
		: 'export {}',
	fix = false,
	sibling,
	link,
}: OxlintFixture) {
	const directory = mkdtempSync(join(tmpdir(), 'mnigos-oxlint-'))
	const path = join(directory, filename)
	const config = join(directory, '.oxlintrc.json')

	try {
		mkdirSync(dirname(path), { recursive: true })
		writeFileSync(path, code)
		if (sibling) writeFileSync(join(directory, sibling), '')
		if (link) symlinkSync(path, join(directory, link))
		writeFileSync(
			config,
			JSON.stringify({
				categories: { correctness: 'off' },
				jsPlugins: [plugin],
				rules: Object.fromEntries(
					rules.map(rule => [`mnigos/${rule}`, 'error'])
				),
			})
		)
		const { status, stdout, stderr, error } = spawnSync(
			'bun',
			[
				executable,
				'--config',
				config,
				'--format',
				'json',
				'--threads',
				'1',
				...(fix ? ['--fix'] : []),
				link ?? filename,
			],
			{ cwd: directory, encoding: 'utf-8' }
		)

		if (error) throw error

		strictEqual(stderr, '')
		const output = outputSchema.parse(JSON.parse(stdout))

		strictEqual(output.number_of_files, 1)
		return {
			status,
			diagnostics: output.diagnostics,
			code: readFileSync(path, 'utf-8'),
		}
	} finally {
		rmSync(directory, { recursive: true, force: true })
	}
}
