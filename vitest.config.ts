/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config'

export default getViteConfig({
	test: {
		globals: true,
		include: [
			'src/**/*.spec.ts',
			'{tooling,scripts,.github/scripts}/**/*.spec.ts',
		],
	},
})
