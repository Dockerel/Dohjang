import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_map_marker_cluster/flutter_map_marker_cluster.dart';
import 'package:latlong2/latlong.dart';
import '../../core/config/env.dart';
import '../../models/pin_model.dart';
import 'pin_detail_sheet.dart';

/// Reusable pin-only world map (no country coloring) used in both:
/// 1) Main World Map tab (all pins / my pins)
/// 2) Group Detail's second tab ('공유 핀' — group-scoped shared pins)
class PinWorldMapView extends StatelessWidget {
  final List<PinSummaryModel> pins;
  final LatLng initialCenter;
  final double initialZoom;

  const PinWorldMapView({
    super.key,
    required this.pins,
    this.initialCenter = const LatLng(36.5, 127.8),
    this.initialZoom = 3.0,
  });

  @override
  Widget build(BuildContext context) {
    final center = pins.isNotEmpty
        ? LatLng(pins.first.latitude, pins.first.longitude)
        : initialCenter;

    final markers = pins.map((pin) {
      return Marker(
        key: ValueKey('pin_${pin.id}'),
        point: LatLng(pin.latitude, pin.longitude),
        width: 56,
        height: 64,
        child: GestureDetector(
          onTap: () => showModalBottomSheet<void>(
            context: context,
            isScrollControlled: true,
            builder: (_) => PinDetailSheet(pinId: pin.id),
          ),
          child: _PhotoPinMarker(pin: pin),
        ),
      );
    }).toList();

    return FlutterMap(
      options: MapOptions(
        initialCenter: center,
        initialZoom: pins.isNotEmpty ? 4.5 : initialZoom,
        minZoom: 2.0,
        maxZoom: 18.0,
      ),
      children: [
        TileLayer(
          urlTemplate: AppEnv.mapTileUrl,
          userAgentPackageName: 'com.dohjang.mobile',
        ),
        MarkerClusterLayerWidget(
          options: MarkerClusterLayerOptions(
            maxClusterRadius: 48,
            size: const Size(48, 48),
            markers: markers,
            builder: (context, clusterMarkers) {
              return Container(
                decoration: BoxDecoration(
                  color: const Color(0xFFD9483B),
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white, width: 2.5),
                  boxShadow: const [
                    BoxShadow(
                      color: Color.fromRGBO(0, 0, 0, 0.25),
                      blurRadius: 6,
                    ),
                  ],
                ),
                alignment: Alignment.center,
                child: Text(
                  '${clusterMarkers.length}',
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _PhotoPinMarker extends StatelessWidget {
  final PinSummaryModel pin;

  const _PhotoPinMarker({required this.pin});

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Stack(
          clipBehavior: Clip.none,
          children: [
            Container(
              width: 46,
              height: 46,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: const Color(0xFFD9483B),
                border: Border.all(color: Colors.white, width: 2.5),
                boxShadow: const [
                  BoxShadow(
                    color: Color.fromRGBO(0, 0, 0, 0.28),
                    blurRadius: 6,
                  ),
                ],
              ),
              child: ClipOval(
                child: pin.coverThumbnailUrl != null
                    ? CachedNetworkImage(
                        imageUrl: pin.coverThumbnailUrl!,
                        fit: BoxFit.cover,
                        errorWidget: (_, __, ___) => const Icon(
                          Icons.push_pin_rounded,
                          color: Colors.white,
                          size: 20,
                        ),
                      )
                    : const Icon(
                        Icons.push_pin_rounded,
                        color: Colors.white,
                        size: 20,
                      ),
              ),
            ),
            if (pin.photoCount > 1)
              Positioned(
                right: -4,
                top: -4,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 5,
                    vertical: 1,
                  ),
                  decoration: BoxDecoration(
                    color: Colors.black87,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    '${pin.photoCount}',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 10,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
          ],
        ),
        const Icon(
          Icons.arrow_drop_down,
          size: 16,
          color: Color(0xFFD9483B),
        ),
      ],
    );
  }
}
