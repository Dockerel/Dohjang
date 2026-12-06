import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart';
import '../../core/config/env.dart';
import '../../core/utils/exif_helper.dart';
import '../../models/media_model.dart';
import '../../models/pin_model.dart';
import '../groups/groups_repository.dart';
import '../groups/media_repository.dart';
import 'pins_repository.dart';

class _PickedPhoto {
  final String filename;
  final Uint8List bytes;
  final ExifMetadata exif;

  _PickedPhoto({
    required this.filename,
    required this.bytes,
    required this.exif,
  });
}

class CreatePinScreen extends ConsumerStatefulWidget {
  final String? initialGroupId;
  final List<MediaItemModel>? preselectedMedia;

  const CreatePinScreen({
    super.key,
    this.initialGroupId,
    this.preselectedMedia,
  });

  @override
  ConsumerState<CreatePinScreen> createState() => _CreatePinScreenState();
}

class _CreatePinScreenState extends ConsumerState<CreatePinScreen> {
  final _descController = TextEditingController();
  final _picker = ImagePicker();

  final List<_PickedPhoto> _pickedPhotos = [];
  late final List<MediaItemModel> _existingMedia;
  String? _selectedGroupId;
  LatLng? _pinPoint;
  DateTime? _visitedAt;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _selectedGroupId = widget.initialGroupId;
    _existingMedia = List<MediaItemModel>.from(
      (widget.preselectedMedia ?? []).take(kMaxPinPhotos),
    );
    for (final media in _existingMedia) {
      if (media.latitude != null && media.longitude != null) {
        _pinPoint = LatLng(media.latitude!, media.longitude!);
        _visitedAt = media.takenAt;
        break;
      }
    }
  }

  @override
  void dispose() {
    _descController.dispose();
    super.dispose();
  }

  int get _totalPhotoCount => _existingMedia.length + _pickedPhotos.length;

  Future<void> _pickPhotos() async {
    final remaining = kMaxPinPhotos - _totalPhotoCount;
    if (remaining <= 0) {
      _showSnack('핀에는 최대 $kMaxPinPhotos장까지 선택할 수 있습니다.');
      return;
    }

    final files = await _picker.pickMultiImage(limit: remaining);
    if (files.isEmpty) return;

    for (final file in files.take(remaining)) {
      final bytes = await file.readAsBytes();
      final exif = await ExifHelper.extractFromBytes(bytes);
      _pickedPhotos.add(
        _PickedPhoto(filename: file.name, bytes: bytes, exif: exif),
      );
      if (_pinPoint == null && exif.hasLocation) {
        _pinPoint = LatLng(exif.latitude!, exif.longitude!);
        _visitedAt = exif.takenAt;
      }
    }
    if (mounted) setState(() {});
  }

  Future<void> _submit() async {
    final photoErr = validatePinPhotoCount(_totalPhotoCount);
    if (photoErr != null) {
      _showSnack(photoErr);
      return;
    }
    if (_pinPoint == null) {
      _showSnack('사진에 위치정보가 없습니다. 지도를 눌러 핀 위치를 지정해 주세요.');
      return;
    }
    final description = _descController.text.trim();
    if (description.isEmpty) {
      _showSnack('간단한 설명을 입력해 주세요.');
      return;
    }

    setState(() => _submitting = true);
    try {
      final mediaIds = _existingMedia.map((m) => m.id).toList();

      if (_pickedPhotos.isNotEmpty) {
        final uploaded =
            await ref.read(mediaRepositoryProvider).uploadPhotos(
                  groupId: _selectedGroupId,
                  files: _pickedPhotos
                      .map(
                        (p) => PendingPhotoUpload(
                          filename: p.filename,
                          bytes: p.bytes,
                          mimeType: 'image/jpeg',
                          latitude: p.exif.latitude ?? _pinPoint!.latitude,
                          longitude: p.exif.longitude ?? _pinPoint!.longitude,
                          takenAt: p.exif.takenAt,
                        ),
                      )
                      .toList(),
                );
        mediaIds.addAll(uploaded.map((e) => e.id));
      }

      await ref.read(pinsRepositoryProvider).createPin(
            latitude: _pinPoint!.latitude,
            longitude: _pinPoint!.longitude,
            description: description,
            mediaIds: mediaIds.take(kMaxPinPhotos).toList(),
            groupId: _selectedGroupId,
            visitedAt: _visitedAt,
          );

      if (mounted) {
        Navigator.of(context).pop(true);
      }
    } catch (e) {
      _showSnack('핀 등록 실패: $e');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _showSnack(String message) {
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final groupsAsync = ref.watch(myGroupsProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('지도에 도장 찍기'),
        actions: [
          TextButton(
            onPressed: _submitting ? null : _submit,
            child: _submitting
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text('등록'),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                '사진 ($_totalPhotoCount/$kMaxPinPhotos)',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              OutlinedButton.icon(
                onPressed: _totalPhotoCount >= kMaxPinPhotos ? null : _pickPhotos,
                icon: const Icon(Icons.add_photo_alternate_outlined),
                label: const Text('사진 선택'),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (_totalPhotoCount == 0)
            Container(
              height: 96,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: Colors.grey.shade100,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: Colors.grey.shade300),
              ),
              child: const Text('사진을 고르면 EXIF 위치정보를 자동으로 가져옵니다.'),
            )
          else
            SizedBox(
              height: 96,
              child: ListView(
                scrollDirection: Axis.horizontal,
                children: [
                  for (var i = 0; i < _existingMedia.length; i++)
                    _PhotoPreviewTile(
                      child: Image.network(
                        _existingMedia[i].thumbnailUrl,
                        fit: BoxFit.cover,
                      ),
                      onRemove: () =>
                          setState(() => _existingMedia.removeAt(i)),
                    ),
                  for (var i = 0; i < _pickedPhotos.length; i++)
                    _PhotoPreviewTile(
                      child: Image.memory(
                        _pickedPhotos[i].bytes,
                        fit: BoxFit.cover,
                      ),
                      onRemove: () =>
                          setState(() => _pickedPhotos.removeAt(i)),
                    ),
                ],
              ),
            ),
          const SizedBox(height: 16),
          Text(
            _pinPoint != null
                ? '핀 위치 (${_pinPoint!.latitude.toStringAsFixed(4)}, ${_pinPoint!.longitude.toStringAsFixed(4)})'
                : '핀 위치 — 지도를 탭해 위치를 선택하세요',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 8),
          SizedBox(
            height: 200,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: FlutterMap(
                options: MapOptions(
                  initialCenter: _pinPoint ?? const LatLng(37.5665, 126.9780),
                  initialZoom: _pinPoint != null ? 13 : 4,
                  onTap: (_, latLng) => setState(() => _pinPoint = latLng),
                ),
                children: [
                  TileLayer(
                    urlTemplate: AppEnv.mapTileUrl,
                    userAgentPackageName: 'com.dohjang.mobile',
                  ),
                  if (_pinPoint != null)
                    MarkerLayer(
                      markers: [
                        Marker(
                          point: _pinPoint!,
                          width: 40,
                          height: 40,
                          child: const Icon(
                            Icons.location_on,
                            color: Color(0xFFD9483B),
                            size: 38,
                          ),
                        ),
                      ],
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _descController,
            maxLength: 300,
            maxLines: 3,
            decoration: const InputDecoration(
              labelText: '간단한 설명',
              hintText: '이 장소의 기억을 짧게 남겨보세요',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          groupsAsync.when(
            data: (groups) => DropdownButtonFormField<String?>(
              initialValue: _selectedGroupId,
              decoration: const InputDecoration(
                labelText: '여행 그룹 설정 (선택 — 그룹에 자동 공유)',
                border: OutlineInputBorder(),
              ),
              items: [
                const DropdownMenuItem<String?>(
                  value: null,
                  child: Text('개인 핀 (그룹 공유 안 함)'),
                ),
                ...groups.map(
                  (g) => DropdownMenuItem<String?>(
                    value: g.id,
                    child: Text(g.name),
                  ),
                ),
              ],
              onChanged: (v) => setState(() => _selectedGroupId = v),
            ),
            loading: () => const LinearProgressIndicator(),
            error: (_, __) => const SizedBox.shrink(),
          ),
        ],
      ),
    );
  }
}

class _PhotoPreviewTile extends StatelessWidget {
  final Widget child;
  final VoidCallback onRemove;

  const _PhotoPreviewTile({
    required this.child,
    required this.onRemove,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 90,
      height: 90,
      margin: const EdgeInsets.only(right: 8),
      child: Stack(
        fit: StackFit.expand,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(10),
            child: child,
          ),
          Positioned(
            top: 4,
            right: 4,
            child: GestureDetector(
              onTap: onRemove,
              child: Container(
                padding: const EdgeInsets.all(2),
                decoration: const BoxDecoration(
                  color: Colors.black54,
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.close, size: 16, color: Colors.white),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
