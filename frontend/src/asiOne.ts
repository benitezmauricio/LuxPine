const configuredUrl = import.meta.env.VITE_ASI_ONE_URL?.trim()

export const asiOneUrl = /^https:\/\//i.test(configuredUrl ?? '')
  ? configuredUrl
  : 'https://asi1.ai/ai/luxpine-agent'
