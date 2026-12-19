import { definePlugin } from '@oxlint/plugins'
import { declarationGroupSpacingRule } from './rules/declaration-group-spacing.rule.mts'
import { declarationJsdocRule } from './rules/declaration-jsdoc.rule.mts'
import { fileRoleFolderRule } from './rules/file-role-folder.rule.mts'
import { fileRoleSuffixRule } from './rules/file-role-suffix.rule.mts'
import { helperJsdocRule } from './rules/helper-jsdoc.rule.mts'
import { inferredTypePlacementRule } from './rules/inferred-type-placement.rule.mts'
import { layerDirectionRule } from './rules/layer-direction.rule.mts'
import { moduleLayoutRule } from './rules/module-layout.rule.mts'
import { noInlineParamTypeRule } from './rules/no-inline-param-type.rule.mts'
import { noLetRule } from './rules/no-let.rule.mts'
import { noSelfKeyedSatisfiesRule } from './rules/no-self-keyed-satisfies.rule.mts'
import { specBesideSourceRule } from './rules/spec-beside-source.rule.mts'
import { testHookSpacingRule } from './rules/test-hook-spacing.rule.mts'
import { typeParamPrefixRule } from './rules/type-param-prefix.rule.mts'

export default definePlugin({
	meta: { name: 'mnigos' },
	rules: {
		'declaration-group-spacing': declarationGroupSpacingRule,
		'declaration-jsdoc': declarationJsdocRule,
		'file-role-folder': fileRoleFolderRule,
		'file-role-suffix': fileRoleSuffixRule,
		'helper-jsdoc': helperJsdocRule,
		'inferred-type-placement': inferredTypePlacementRule,
		'layer-direction': layerDirectionRule,
		'module-layout': moduleLayoutRule,
		'no-inline-param-type': noInlineParamTypeRule,
		'no-let': noLetRule,
		'no-self-keyed-satisfies': noSelfKeyedSatisfiesRule,
		'spec-beside-source': specBesideSourceRule,
		'test-hook-spacing': testHookSpacingRule,
		'type-param-prefix': typeParamPrefixRule,
	},
})
