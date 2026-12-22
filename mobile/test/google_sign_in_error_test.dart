import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pingmycar_mobile/services/google_sign_in_service.dart';

void main() {
  test('unregistered signing certificate (ApiException: 10) is explained', () {
    final msg = googleSignInErrorMessage(PlatformException(code: 'sign_in_failed', message: 'com.google.android.gms.common.api.ApiException: 10: '));
    expect(msg, contains('code 10'));
  });

  test('network and cancel map to friendly text', () {
    expect(googleSignInErrorMessage(PlatformException(code: 'network_error')), contains('offline'));
    expect(googleSignInErrorMessage(PlatformException(code: 'sign_in_canceled')), contains('cancelled'));
  });

  test('the Play services code is shown, and 12500 has its own message', () {
    expect(
      googleSignInErrorMessage(PlatformException(code: 'sign_in_failed', message: 'com.google.android.gms.common.api.ApiException: 12500: ')),
      contains('code 12500'),
    );
    expect(
      googleSignInErrorMessage(PlatformException(code: 'sign_in_failed', message: 'com.google.android.gms.common.api.ApiException: 8: ')),
      'Google sign-in failed (sign_in_failed, code 8). Please try again.',
    );
    expect(googleSignInErrorMessage(PlatformException(code: 'failed_to_recover_auth')), contains('(failed_to_recover_auth)'));
  });
}
