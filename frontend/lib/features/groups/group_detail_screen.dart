import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:share_plus/share_plus.dart';
import '../../core/utils/exif_helper.dart';
import '../../models/group_model.dart';
import '../../models/media_model.dart';
import '../../models/pin_model.dart';
import '../world_map/create_pin_screen.dart';
import '../world_map/pin_world_map_view.dart';
import '../world_map/pins_repository.dart';
import 'groups_repository.dart';
import 'media_repository.dart';

typedef GroupMediaFilter = ({
  String groupId,
  String? uploaderId,
  MediaItemType? mediaType,
});

final groupMediaProvider =
    FutureProvider.family<List<MediaItemModel>, GroupMediaFilter>(
  (ref, filter) => ref.watch(mediaRepositoryProvider).listGroupMedia(
        groupId: filter.groupId,
        uploaderId: filter.uploaderId,
        mediaType: filter.mediaType,
      ),
);

final groupSharedPinsProvider =
    FutureProvider.family<List<PinSummaryModel>, String>((ref, groupId) {
  return ref
      .watch(pinsRepositoryProvider)
      .listPins(scope: 'GROUP', groupId: groupId);
});

/// Group detail screen cleanly separated into two tabs:
/// 1) '사진 폴더' (Default — NO world map! Browse & share photos/videos by member directory)
/// 2) '공유 핀' (Group-scoped pins on world map: pin + short description + up to 5 photos)
class GroupDetailScreen extends ConsumerStatefulWidget {
  final String groupId;

  const GroupDetailScreen({super.key, required this.groupId});

  @override
  ConsumerState<GroupDetailScreen> createState() => _GroupDetailScreenState();
}

class _GroupDetailScreenState extends ConsumerState<GroupDetailScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  final _picker = ImagePicker();

  String? _selectedUploaderId;
  MediaItemType? _selectedType;
  final Set<String> _selectedMediaIds = {};
  bool _uploading = false;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    _tabController.addListener(() {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  GroupMediaFilter get _currentFilter => (
        groupId: widget.groupId,
        uploaderId: _selectedUploaderId,
        mediaType: _selectedType,
      );

  Future<void> _uploadMediaBatch({required bool isVideo}) async {
    setState(() => _uploading = true);
    try {
      final pending = <PendingPhotoUpload>[];
      if (isVideo) {
        final video = await _picker.pickVideo(source: ImageSource.gallery);
        if (video == null) return;
        final bytes = await video.readAsBytes();
        pending.add(
          PendingPhotoUpload(
            filename: video.name,
            bytes: bytes,
            mimeType: 'video/mp4',
            mediaType: MediaItemType.video,
          ),
        );
      } else {
        final images = await _picker.pickMultiImage();
        if (images.isEmpty) return;
        for (final img in images) {
          final bytes = await img.readAsBytes();
          final exif = await ExifHelper.extractFromBytes(bytes);
          pending.add(
            PendingPhotoUpload(
              filename: img.name,
              bytes: bytes,
              mimeType: 'image/jpeg',
              mediaType: MediaItemType.photo,
              latitude: exif.latitude,
              longitude: exif.longitude,
              takenAt: exif.takenAt,
            ),
          );
        }
      }

      if (pending.isEmpty) return;
      await ref.read(mediaRepositoryProvider).uploadPhotos(
            groupId: widget.groupId,
            files: pending,
          );
      ref.invalidate(groupDetailProvider(widget.groupId));
      ref.invalidate(groupMediaProvider(_currentFilter));
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('${pending.length}개 항목을 내 디렉터리에 올렸습니다.')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text('업로드 실패: $e')));
      }
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _saveSelectedOriginals() async {
    if (_selectedMediaIds.isEmpty) return;
    setState(() => _saving = true);
    try {
      final count = await ref
          .read(mediaRepositoryProvider)
          .saveOriginalsToGallery(
            groupId: widget.groupId,
            mediaIds: _selectedMediaIds.toList(),
          );
      setState(() => _selectedMediaIds.clear());
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('$count개 원본을 갤러리에 저장했습니다.')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text('저장 실패: $e')));
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _createPinFromSelection(List<MediaItemModel> allItems) async {
    final selectedPhotos = allItems
        .where((m) => _selectedMediaIds.contains(m.id) && !m.isVideo)
        .toList();

    final err = validatePinPhotoCount(selectedPhotos.length);
    if (err != null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(err)));
      return;
    }

    final created = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => CreatePinScreen(
          initialGroupId: widget.groupId,
          preselectedMedia: selectedPhotos,
        ),
      ),
    );
    if (created == true) {
      setState(() => _selectedMediaIds.clear());
      ref.invalidate(groupSharedPinsProvider(widget.groupId));
      ref.invalidate(groupDetailProvider(widget.groupId));
      _tabController.animateTo(1);
    }
  }

  @override
  Widget build(BuildContext context) {
    final detailAsync = ref.watch(groupDetailProvider(widget.groupId));

    return detailAsync.when(
      loading: () => const Scaffold(
        body: Center(child: CircularProgressIndicator()),
      ),
      error: (err, _) => Scaffold(
        appBar: AppBar(title: const Text('여행 그룹')),
        body: Center(child: Text('그룹을 불러오지 못했습니다: $err')),
      ),
      data: (detail) {
        return Scaffold(
          appBar: AppBar(
            title: Text(detail.name),
            actions: [
              IconButton(
                tooltip: '초대 링크 공유',
                icon: const Icon(Icons.share_rounded),
                onPressed: () async {
                  final invite = detail.invite ??
                      await ref
                          .read(groupsRepositoryProvider)
                          .createInvite(widget.groupId);
                  await Share.share(
                    '[도장] "${detail.name}" 여행 그룹에 초대합니다!\n${invite.deepLink}',
                  );
                },
              ),
            ],
            bottom: TabBar(
              controller: _tabController,
              tabs: [
                Tab(
                  icon: const Icon(Icons.folder_copy_outlined),
                  text: '사진 폴더 (${detail.totalMediaCount})',
                ),
                Tab(
                  icon: const Icon(Icons.public_rounded),
                  text: '공유 핀 (${detail.totalPinCount})',
                ),
              ],
            ),
          ),
          body: TabBarView(
            controller: _tabController,
            physics: const NeverScrollableScrollPhysics(),
            children: [
              _buildPhotoDirectoryTab(detail),
              _buildSharedPinsMapTab(),
            ],
          ),
          floatingActionButton: _tabController.index == 0
              ? _buildPhotoTabFab()
              : FloatingActionButton.extended(
                  onPressed: () async {
                    final created = await Navigator.of(context).push<bool>(
                      MaterialPageRoute(
                        builder: (_) => CreatePinScreen(
                          initialGroupId: widget.groupId,
                        ),
                      ),
                    );
                    if (created == true) {
                      ref.invalidate(groupSharedPinsProvider(widget.groupId));
                      ref.invalidate(groupDetailProvider(widget.groupId));
                      ref.invalidate(groupMediaProvider(_currentFilter));
                    }
                  },
                  icon: const Icon(Icons.add_location_alt_rounded),
                  label: const Text('그룹 핀 찍기'),
                ),
        );
      },
    );
  }

  Widget _buildPhotoTabFab() {
    if (_uploading) {
      return const FloatingActionButton(
        onPressed: null,
        child: CircularProgressIndicator(),
      );
    }
    return FloatingActionButton.extended(
      onPressed: () {
        showModalBottomSheet<void>(
          context: context,
          builder: (ctx) => SafeArea(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                ListTile(
                  leading: const Icon(Icons.photo_library_outlined),
                  title: const Text('사진 여러 장 올리기 (위치 자동 추출)'),
                  onTap: () {
                    Navigator.pop(ctx);
                    _uploadMediaBatch(isVideo: false);
                  },
                ),
                ListTile(
                  leading: const Icon(Icons.videocam_outlined),
                  title: const Text('영상 올리기'),
                  onTap: () {
                    Navigator.pop(ctx);
                    _uploadMediaBatch(isVideo: true);
                  },
                ),
              ],
            ),
          ),
        );
      },
      icon: const Icon(Icons.cloud_upload_outlined),
      label: const Text('사진·영상 업로드'),
    );
  }

  Widget _buildPhotoDirectoryTab(TripGroupDetail detail) {
    final mediaAsync = ref.watch(groupMediaProvider(_currentFilter));

    return Column(
      children: [
        // Member-by-member directory bar (no map shown here)
        SizedBox(
          height: 60,
          child: ListView(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            scrollDirection: Axis.horizontal,
            children: [
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  avatar: const Icon(Icons.folder_outlined, size: 18),
                  label: Text('전체 (${detail.totalMediaCount})'),
                  selected: _selectedUploaderId == null,
                  onSelected: (_) => setState(() {
                    _selectedUploaderId = null;
                    _selectedMediaIds.clear();
                  }),
                ),
              ),
              ...detail.memberDirectories.map(
                (member) => Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    avatar: const Icon(Icons.folder_shared_outlined, size: 18),
                    label: Text('${member.nickname} (${member.mediaCount})'),
                    selected: _selectedUploaderId == member.userId,
                    onSelected: (_) => setState(() {
                      _selectedUploaderId = member.userId;
                      _selectedMediaIds.clear();
                    }),
                  ),
                ),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Row(
            children: [
              FilterChip(
                label: const Text('사진만'),
                selected: _selectedType == MediaItemType.photo,
                onSelected: (v) => setState(
                  () => _selectedType = v ? MediaItemType.photo : null,
                ),
              ),
              const SizedBox(width: 8),
              FilterChip(
                label: const Text('영상만'),
                selected: _selectedType == MediaItemType.video,
                onSelected: (v) => setState(
                  () => _selectedType = v ? MediaItemType.video : null,
                ),
              ),
              const Spacer(),
              if (_selectedMediaIds.isNotEmpty)
                TextButton(
                  onPressed: () => setState(() => _selectedMediaIds.clear()),
                  child: Text('선택 해제 (${_selectedMediaIds.length})'),
                ),
            ],
          ),
        ),
        const Divider(height: 1),
        Expanded(
          child: mediaAsync.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (err, _) => Center(child: Text('목록 조회 실패: $err')),
            data: (items) {
              if (items.isEmpty) {
                return const Center(
                  child: Text('이 폴더에 아직 올라온 사진·영상이 없습니다.'),
                );
              }
              return Column(
                children: [
                  if (_selectedMediaIds.isNotEmpty)
                    Material(
                      color: const Color(0xFFFFEFEA),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 8,
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: FilledButton.tonalIcon(
                                onPressed:
                                    _saving ? null : _saveSelectedOriginals,
                                icon: const Icon(Icons.download_rounded),
                                label: Text(
                                  _saving ? '저장 중...' : '원본 일괄 저장',
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: FilledButton.icon(
                                onPressed: () => _createPinFromSelection(items),
                                icon: const Icon(Icons.push_pin_outlined),
                                label: const Text('선택으로 핀 찍기'),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  Expanded(
                    child: GridView.builder(
                      padding: const EdgeInsets.all(6),
                      gridDelegate:
                          const SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: 3,
                        crossAxisSpacing: 4,
                        mainAxisSpacing: 4,
                      ),
                      itemCount: items.length,
                      itemBuilder: (context, index) {
                        final item = items[index];
                        final selected = _selectedMediaIds.contains(item.id);
                        return GestureDetector(
                          onTap: () {
                            setState(() {
                              if (selected) {
                                _selectedMediaIds.remove(item.id);
                              } else {
                                _selectedMediaIds.add(item.id);
                              }
                            });
                          },
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(6),
                                child: CachedNetworkImage(
                                  imageUrl: item.thumbnailUrl,
                                  fit: BoxFit.cover,
                                  placeholder: (_, __) =>
                                      Container(color: Colors.grey.shade200),
                                  errorWidget: (_, __, ___) =>
                                      const Icon(Icons.broken_image_outlined),
                                ),
                              ),
                              if (item.isVideo)
                                const Positioned(
                                  right: 6,
                                  bottom: 6,
                                  child: Icon(
                                    Icons.play_circle_filled,
                                    color: Colors.white,
                                  ),
                                ),
                              if (item.latitude != null)
                                const Positioned(
                                  left: 4,
                                  bottom: 4,
                                  child: Icon(
                                    Icons.location_on,
                                    size: 16,
                                    color: Colors.white,
                                  ),
                                ),
                              if (selected)
                                Container(
                                  decoration: BoxDecoration(
                                    color: const Color.fromRGBO(217, 72, 59, 0.35),
                                    borderRadius: BorderRadius.circular(6),
                                    border: Border.all(
                                      color: const Color(0xFFD9483B),
                                      width: 2.5,
                                    ),
                                  ),
                                  alignment: Alignment.topRight,
                                  padding: const EdgeInsets.all(4),
                                  child: const Icon(
                                    Icons.check_circle,
                                    color: Colors.white,
                                    size: 20,
                                  ),
                                ),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                ],
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _buildSharedPinsMapTab() {
    final pinsAsync = ref.watch(groupSharedPinsProvider(widget.groupId));
    return pinsAsync.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (err, _) => Center(child: Text('공유 핀을 불러오지 못했습니다: $err')),
      data: (pins) => Stack(
        children: [
          PinWorldMapView(pins: pins),
          if (pins.isEmpty)
            Positioned(
              top: 16,
              left: 16,
              right: 16,
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Text(
                    '아직 이 그룹에 찍힌 공유 핀이 없습니다. 사진 폴더에서 사진을 선택하거나 우측 하단 버튼으로 핀을 찍어보세요.',
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
