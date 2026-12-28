import { inject } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { switchMap } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { bayCheckApiBaseUrl } from './msal-config';

export const bayCheckAuthInterceptor: HttpInterceptorFn = (request, next) => {
  const isBayCheckApiRequest =
    request.url === bayCheckApiBaseUrl
    || request.url.startsWith(`${bayCheckApiBaseUrl}/`);

  if (!isBayCheckApiRequest) {
    return next(request);
  }

  return inject(AuthService).getApiAccessToken().pipe(
    switchMap((accessToken) => next(request.clone({
      setHeaders: {
        Authorization: `Bearer ${accessToken}`
      }
    })))
  );
};
