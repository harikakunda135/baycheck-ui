import { createEnvironmentInjector, EnvironmentInjector, importProvidersFrom } from '@angular/core';
import { MsalModule, MsalService } from '@azure/msal-angular';
import { InteractionRequiredAuthError, InteractionType, PublicClientApplication } from '@azure/msal-browser';
import {
  bayCheckApiBaseUrl,
  bayCheckApiScope,
  bayCheckAuthority,
  bayCheckSpaClientId
} from './msal-config';

export function createMsalService(parent: EnvironmentInjector): MsalService {
  const redirectUri = window.location.origin;
  const instance = new PublicClientApplication({
    auth: {
      clientId: bayCheckSpaClientId,
      authority: bayCheckAuthority,
      redirectUri,
      postLogoutRedirectUri: redirectUri
    },
    cache: {
      cacheLocation: 'sessionStorage'
    },
    system: {
      loggerOptions: {
        loggerCallback: (logLevel: number, message: string) => {
          if (logLevel >= 2) {
            console.debug(message);
          }
        },
        piiLoggingEnabled: false
      }
    }
  });
  const injector = createEnvironmentInjector([
    importProvidersFrom(MsalModule.forRoot(
      instance,
      { interactionType: InteractionType.Redirect, authRequest: { scopes: [bayCheckApiScope] } },
      {
        interactionType: InteractionType.Redirect,
        protectedResourceMap: new Map([[`${bayCheckApiBaseUrl}/*`, [bayCheckApiScope]]])
      }
    ))
  ], parent);
  return injector.get(MsalService);
}

export function isInteractionRequired(error: unknown): boolean {
  return error instanceof InteractionRequiredAuthError;
}
