import 'package:dohjang/core/utils/exif_helper.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('ExifHelper', () {
    test('converts DMS coordinates to positive decimal for N/E', () {
      final lat = ExifHelper.dmsToDecimal(
        degrees: 35,
        minutes: 39,
        seconds: 34.2,
        isNegative: false,
      );
      final lng = ExifHelper.dmsToDecimal(
        degrees: 139,
        minutes: 42,
        seconds: 1.44,
        isNegative: false,
      );
      expect(lat, closeTo(35.6595, 0.0001));
      expect(lng, closeTo(139.7004, 0.0001));
    });

    test('applies negative sign for S/W coordinates', () {
      final lat = ExifHelper.dmsToDecimal(
        degrees: 33,
        minutes: 52,
        seconds: 7.68,
        isNegative: true,
      );
      expect(lat, closeTo(-33.8688, 0.0001));
    });

    test('parses EXIF DateTimeOriginal string', () {
      final dt = ExifHelper.parseExifDateTime('2026:10:02 18:45:10');
      expect(dt, isNotNull);
      expect(dt!.year, 2026);
      expect(dt.month, 10);
      expect(dt.day, 2);
      expect(dt.hour, 18);
    });

    test('returns null for missing or malformed EXIF date', () {
      expect(ExifHelper.parseExifDateTime(null), isNull);
      expect(ExifHelper.parseExifDateTime('invalid'), isNull);
    });
  });
}
