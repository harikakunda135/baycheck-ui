const runtimeConfig = window.__BAYCHECK_CONFIG__ ?? {
  apiBaseUrl: 'https://localhost:7273',
  apiApplicationId: 'e12a74f7-0f7c-43fb-9019-00ea16756084',
  tenantId: '7ada774b-a422-4f34-b1f7-f9b5d8e749e9',
  spaClientId: 'bc290ce9-5ee8-421c-9c52-291d847c33c6'
};

export const bayCheckApiBaseUrl = runtimeConfig.apiBaseUrl.replace(/\/+$/, '');
export const bayCheckApiApplicationId = runtimeConfig.apiApplicationId;
export const bayCheckApiScope =
  `api://${bayCheckApiApplicationId}/access_as_user`;
export const bayCheckAuthority =
  `https://login.microsoftonline.com/${runtimeConfig.tenantId}`;
export const bayCheckSpaClientId = runtimeConfig.spaClientId;

export const loginRequest = {
  scopes: [bayCheckApiScope]
};
