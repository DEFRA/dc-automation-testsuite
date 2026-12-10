import { config as chromeConfig } from './wdio.local.conf.js'

const toEdge = ({ 'goog:chromeOptions': options, ...capability }) => ({
    ...capability,

    browserName: 'MicrosoftEdge',

    'wdio:enforceWebDriverClassic': true,

    'ms:edgeOptions': {
        ...(options || {}),

        args: [
            ...(options?.args || []),

            '--user-data-dir=C:\\edge-automation-profile',
            '--profile-directory=Default',
            '--no-first-run'
        ]
    }
})

export const config = {
    ...chromeConfig,

    capabilities: chromeConfig.capabilities.map(toEdge)
}