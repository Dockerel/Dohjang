import 'dart:typed_data';
import 'package:exif/exif.dart';

class ExifMetadata {
  final double? latitude;
  final double? longitude;
  final DateTime? takenAt;

  const ExifMetadata({
    this.latitude,
    this.longitude,
    this.takenAt,
  });

  bool get hasLocation => latitude != null && longitude != null;
}

class ExifHelper {
  static Future<ExifMetadata> extractFromBytes(Uint8List bytes) async {
    try {
      final tags = await readExifFromBytes(bytes);
      return parseFromTags(tags);
    } catch (_) {
      return const ExifMetadata();
    }
  }

  static ExifMetadata parseFromTags(Map<String, IfdTag> tags) {
    final latTag = tags['GPS GPSLatitude'];
    final latRef = tags['GPS GPSLatitudeRef']?.printable.trim().toUpperCase();
    final lngTag = tags['GPS GPSLongitude'];
    final lngRef = tags['GPS GPSLongitudeRef']?.printable.trim().toUpperCase();

    double? lat;
    double? lng;

    if (latTag != null && lngTag != null) {
      final latValues = _extractRatios(latTag);
      final lngValues = _extractRatios(lngTag);
      if (latValues != null && lngValues != null) {
        lat = dmsToDecimal(
          degrees: latValues[0],
          minutes: latValues[1],
          seconds: latValues[2],
          isNegative: latRef == 'S',
        );
        lng = dmsToDecimal(
          degrees: lngValues[0],
          minutes: lngValues[1],
          seconds: lngValues[2],
          isNegative: lngRef == 'W',
        );
      }
    }

    final rawDate = tags['EXIF DateTimeOriginal']?.printable ??
        tags['Image DateTime']?.printable;
    final takenAt = parseExifDateTime(rawDate);

    return ExifMetadata(latitude: lat, longitude: lng, takenAt: takenAt);
  }

  static double dmsToDecimal({
    required double degrees,
    required double minutes,
    required double seconds,
    required bool isNegative,
  }) {
    final value = degrees + (minutes / 60.0) + (seconds / 3600.0);
    return isNegative ? -value : value;
  }

  static DateTime? parseExifDateTime(String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;
    // EXIF format: "YYYY:MM:DD HH:MM:SS"
    final parts = raw.trim().split(' ');
    if (parts.length != 2) return null;
    final isoDate = parts[0].replaceAll(':', '-');
    return DateTime.tryParse('${isoDate}T${parts[1]}');
  }

  static List<double>? _extractRatios(IfdTag tag) {
    final values = tag.values.toList();
    if (values.length < 3) return null;
    final result = <double>[];
    for (var i = 0; i < 3; i++) {
      final item = values[i];
      if (item is Ratio) {
        if (item.denominator == 0) return null;
        result.add(item.numerator / item.denominator);
      } else if (item is num) {
        result.add(item.toDouble());
      } else {
        return null;
      }
    }
    return result;
  }
}
