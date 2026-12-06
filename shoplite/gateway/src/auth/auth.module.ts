import { Global, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import cookieParser from 'cookie-parser';
import { UsersService } from '../users/users.service';
import { AUTH_CONFIG, AuthConfig, readAuthConfig } from './auth.config';
import { AuthController } from './auth.controller';
import { GoogleClient } from './google.client';
import { LOAD_TEST_TOKEN, LoadTestUser, readLoadTestToken } from './load-test';
import { SessionGuard } from './session.guard';
import { SessionService } from './session.service';

@Global()
@Module({
  providers: [{ provide: AUTH_CONFIG, useFactory: () => readAuthConfig() }],
  exports: [AUTH_CONFIG],
})
class AuthConfigModule {}

@Global()
@Module({
  imports: [
    AuthConfigModule,
    JwtModule.registerAsync({
      inject: [AUTH_CONFIG],
      useFactory: (config: AuthConfig) => ({ secret: config.sessionSecret }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    GoogleClient,
    SessionService,
    SessionGuard,
    UsersService,
    { provide: LOAD_TEST_TOKEN, useFactory: () => readLoadTestToken() },
    LoadTestUser,
  ],
  exports: [SessionService, SessionGuard, LoadTestUser],
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(cookieParser()).forRoutes('{*path}');
  }
}
