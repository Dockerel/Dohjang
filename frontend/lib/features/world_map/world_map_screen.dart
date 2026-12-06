import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../models/pin_model.dart';
import 'create_pin_screen.dart';
import 'pin_world_map_view.dart';
import 'pins_repository.dart';

final worldMapScopeProvider = StateProvider<String>((ref) => 'ALL');

final worldMapPinsProvider = FutureProvider<List<PinSummaryModel>>((ref) async {
  final scope = ref.watch(worldMapScopeProvider);
  return ref.watch(pinsRepositoryProvider).listPins(scope: scope);
});

class WorldMapScreen extends ConsumerWidget {
  const WorldMapScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final scope = ref.watch(worldMapScopeProvider);
    final pinsAsync = ref.watch(worldMapPinsProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('도장 세계지도'),
        actions: [
          IconButton(
            tooltip: '새로고침',
            onPressed: () => ref.invalidate(worldMapPinsProvider),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: Stack(
        children: [
          pinsAsync.when(
            data: (pins) => PinWorldMapView(pins: pins),
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (err, _) => Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text('지도를 불러오지 못했습니다: $err'),
                  const SizedBox(height: 8),
                  FilledButton(
                    onPressed: () => ref.invalidate(worldMapPinsProvider),
                    child: const Text('다시 시도'),
                  ),
                ],
              ),
            ),
          ),
          Positioned(
            top: 12,
            left: 12,
            right: 12,
            child: Row(
              children: [
                ChoiceChip(
                  label: const Text('전체 공유 핀'),
                  selected: scope == 'ALL',
                  onSelected: (_) =>
                      ref.read(worldMapScopeProvider.notifier).state = 'ALL',
                ),
                const SizedBox(width: 8),
                ChoiceChip(
                  label: const Text('내 핀만'),
                  selected: scope == 'MINE',
                  onSelected: (_) =>
                      ref.read(worldMapScopeProvider.notifier).state = 'MINE',
                ),
              ],
            ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () async {
          final created = await Navigator.of(context).push<bool>(
            MaterialPageRoute(builder: (_) => const CreatePinScreen()),
          );
          if (created == true) {
            ref.invalidate(worldMapPinsProvider);
          }
        },
        icon: const Icon(Icons.add_location_alt_rounded),
        label: const Text('도장 찍기'),
      ),
    );
  }
}
