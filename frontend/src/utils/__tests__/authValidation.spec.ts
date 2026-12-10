import { describe, expect, it } from 'vitest';
import {
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  getPasswordRuleStatus,
  validateConfirmPassword,
  validateEmail,
  validateName,
  validatePassword,
} from '../authValidation';

describe('authValidation', () => {
  describe('validateName', () => {
    it('should return required when name is empty or whitespace only', () => {
      expect(validateName('')).toBe('required');
      expect(validateName('   ')).toBe('required');
    });

    it('should return tooShort when trimmed name has fewer than 2 characters', () => {
      expect(validateName(' A ')).toBe('tooShort');
    });

    it('should return tooLong when trimmed name exceeds 100 characters', () => {
      expect(validateName('a'.repeat(NAME_MAX_LENGTH + 1))).toBe('tooLong');
    });

    it('should return null for valid names within bounds', () => {
      expect(validateName('Jo')).toBeNull();
      expect(validateName('a'.repeat(NAME_MAX_LENGTH))).toBeNull();
    });
  });

  describe('validateEmail', () => {
    it('should return required when email is empty', () => {
      expect(validateEmail('   ')).toBe('required');
    });

    it('should return invalid when email format is malformed', () => {
      expect(validateEmail('invalid-email')).toBe('invalid');
      expect(validateEmail('user@domain')).toBe('invalid');
    });

    it('should return tooLong when email exceeds 254 characters', () => {
      const longLocal = 'a'.repeat(EMAIL_MAX_LENGTH);
      expect(validateEmail(`${longLocal}@example.com`)).toBe('tooLong');
    });

    it('should return null for valid emails', () => {
      expect(validateEmail('  dev@forizi.com.br  ')).toBeNull();
    });
  });

  describe('getPasswordRuleStatus & validatePassword', () => {
    it('should evaluate individual password strength rules', () => {
      expect(getPasswordRuleStatus('abc1')).toEqual({
        minLength: false,
        hasLetter: true,
        hasNumber: true,
        hasSpecialChar: false,
      });

      expect(getPasswordRuleStatus('Strong1!')).toEqual({
        minLength: true,
        hasLetter: true,
        hasNumber: true,
        hasSpecialChar: true,
      });
    });

    it('should reject empty, short, oversized, and weak passwords', () => {
      expect(validatePassword('')).toBe('required');
      expect(validatePassword('Ab1!567')).toBe('tooShort');
      expect(validatePassword(`${'A'.repeat(PASSWORD_MAX_LENGTH)}1!`)).toBe('tooLong');
      expect(validatePassword('OnlyLetters!')).toBe('weak');
      expect(validatePassword('12345678!')).toBe('weak');
      expect(validatePassword('Letters1234')).toBe('weak');
    });

    it('should accept passwords meeting all strength rules', () => {
      expect(validatePassword('SecurePass1!')).toBeNull();
    });
  });

  describe('validateConfirmPassword', () => {
    it('should return required when confirmation is empty', () => {
      expect(validateConfirmPassword('SecurePass1!', '')).toBe('required');
    });

    it('should return mismatch when confirmation differs from password', () => {
      expect(validateConfirmPassword('SecurePass1!', 'SecurePass2!')).toBe('mismatch');
    });

    it('should return null when confirmation matches password', () => {
      expect(validateConfirmPassword('SecurePass1!', 'SecurePass1!')).toBeNull();
    });
  });
});
