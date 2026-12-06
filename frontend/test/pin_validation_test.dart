import 'package:dohjang/models/pin_model.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Pin photo count validation (max 5)', () {
    test('rejects 0 photos', () {
      expect(validatePinPhotoCount(0), isNotNull);
    });

    test('accepts 1 to 5 photos', () {
      for (var i = 1; i <= 5; i++) {
        expect(validatePinPhotoCount(i), isNull);
      }
    });

    test('rejects more than 5 photos', () {
      expect(validatePinPhotoCount(6), isNotNull);
      expect(validatePinPhotoCount(10), isNotNull);
    });
  });
}
