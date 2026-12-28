/**
 * @fileoverview 全局安全与外部适配器基础设施模块（InfraModule）
 */
import { Global, Module } from '@nestjs/common';
import { ArticleCryptoService } from './article-crypto.service';
import { AuthTokenService } from './auth-token.service';
import { BanSecurityService } from './ban-security.service';
import { LoginSecurityService } from './login-security.service';
import { MailService } from './mail.service';
import { PasswordCryptoService } from './password-crypto.service';
import { StorageService } from './storage.service';

@Global()
@Module({
  providers: [
    AuthTokenService,
    BanSecurityService,
    LoginSecurityService,
    PasswordCryptoService,
    ArticleCryptoService,
    MailService,
    StorageService
  ],
  exports: [
    AuthTokenService,
    BanSecurityService,
    LoginSecurityService,
    PasswordCryptoService,
    ArticleCryptoService,
    MailService,
    StorageService
  ]
})
export class InfraModule {}
