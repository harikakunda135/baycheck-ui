interface BayCheckRuntimeConfig {
  apiBaseUrl: string;
  apiApplicationId: string;
  tenantId: string;
  spaClientId: string;
}

interface Window {
  __BAYCHECK_CONFIG__?: BayCheckRuntimeConfig;
}
