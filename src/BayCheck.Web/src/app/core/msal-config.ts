const runtimeConfig = window.__BAYCHECK_CONFIG__ ?? {
  apiBaseUrl: 'https://localhost:7273',
  apiApplicationId: 'f34aadcf-7dd4-4b70-aa79-83351017c9e0',
  tenantId: '7ada774b-a422-4f34-b1f7-f9b5d8e749e9',
  spaClientId: '16096503-1021-45ed-a8a5-69534c00989f'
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
