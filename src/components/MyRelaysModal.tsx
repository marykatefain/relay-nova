import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from '@/components/ui/dialog';
import { useUserRelaysContext } from '@/contexts/UserRelaysContext';
import { Server, Network, X, Trash2, Loader2, Plus, AlertTriangle, X as CloseIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useRelayLocations } from '@/hooks/useRelayLocations';
import { Globe, MapPin } from 'lucide-react';

interface MyRelaysModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface RelayListItem {
  url: string;
  read: boolean;
  write: boolean;
}

interface RelayLocation {
  url: string;
  lat: number;
  lng: number;
  city?: string;
  country?: string;
}

function validateNip65Event(event: any): event is { tags: string[][] } {
  return event &&
    event.kind === 10002 &&
    Array.isArray(event.tags) &&
    event.tags.every(tag => Array.isArray(tag) && tag.length >= 2);
}

export function MyRelaysModal({ isOpen, onClose }: MyRelaysModalProps) {
  const { userRelays: relays, isLoading, removeRelay, togglePermission, updateRelayList } = useUserRelaysContext();
  const { data: allRelays, isLoading: isLoadingAllRelays } = useRelayLocations();

  // State for adding new relay
  const [newRelayUrl, setNewRelayUrl] = useState('');
  const [isAddingRelay, setIsAddingRelay] = useState(false);

  // Track which relays are being toggled
  const [togglingRelays, setTogglingRelays] = useState<Set<string>>(new Set());

  // State for custom confirmation dialog
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [relayToRemove, setRelayToRemove] = useState<RelayListItem | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const handleAddRelay = async () => {
    if (!newRelayUrl.trim() || !relays) return;

    setIsAddingRelay(true);
    try {
      // Validate URL format
      let url = newRelayUrl.trim();
      if (!url.startsWith('wss://') && !url.startsWith('ws://')) {
        url = 'wss://' + url;
      }

      // Check if relay already exists
      if (relays.some(relay => relay.url === url)) {
        alert('This relay is already in your list');
        return;
      }

      // Add new relay with default permissions
      const newRelay = { url, read: true, write: true };
      const updatedRelays = [...relays, newRelay];

      await updateRelayList(updatedRelays);
      setNewRelayUrl('');
    } catch (error) {
      console.error('Error adding relay:', error);
      alert('Failed to add relay. Please check the URL and try again.');
    } finally {
      setIsAddingRelay(false);
    }
  };

  const handleTogglePermission = async (relayUrl: string, permission: 'read' | 'write') => {
    setTogglingRelays(prev => new Set(prev).add(relayUrl));
    try {
      await togglePermission(relayUrl, permission);
    } finally {
      setTogglingRelays(prev => {
        const newSet = new Set(prev);
        newSet.delete(relayUrl);
        return newSet;
      });
    }
  };

  const handleRemoveRelay = async () => {
    if (!relayToRemove) return;

    setIsRemoving(true);
    try {
      await removeRelay(relayToRemove.url);
      setShowConfirmDialog(false);
      setRelayToRemove(null);
    } catch (error) {
      console.error('Error removing relay:', error);
      alert('Failed to remove relay. Please try again.');
    } finally {
      setIsRemoving(false);
    }
  };

  const openConfirmDialog = (relay: RelayListItem) => {
    setRelayToRemove(relay);
    setShowConfirmDialog(true);
  };

  const cancelRemove = () => {
    setShowConfirmDialog(false);
    setRelayToRemove(null);
  };

  // Check if we're in a loading state
  const isAnyOperationPending = isLoading || isAddingRelay || togglingRelays.size > 0;

  // Group all relays by country for the "All Relays" tab
  const groupedRelays = allRelays?.reduce((acc, relay) => {
    const country = relay.country || 'Unknown';
    if (!acc[country]) {
      acc[country] = [];
    }
    acc[country].push(relay);
    return acc;
  }, {} as Record<string, RelayLocation[]>) || {};

  const totalCountries = Object.keys(groupedRelays).length;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      // Only close if user explicitly closes the dialog, not due to relay operations
      if (!open) {
        onClose();
      }
    }}>
      <DialogContent className="max-w-4xl h-auto max-h-[85vh] w-[92vw] sm:w-auto bg-gray-900/95 backdrop-blur-md border border-white/10 p-3 sm:p-6">
        <DialogClose className="absolute right-3 top-3 rounded-sm opacity-70 transition-opacity hover:opacity-100 focus:outline-none disabled:pointer-events-none text-white/70 hover:text-white bg-white/10 p-1 hover:bg-white/20">
          <CloseIcon className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </DialogClose>
        <DialogHeader>
          <DialogTitle className="text-white flex items-center gap-2">
            <Network className="w-5 h-5 text-orange-400" />
            Relay Management
          </DialogTitle>
        </DialogHeader>

        {/* Tabs for switching between My Relays and All Relays */}
        <Tabs defaultValue="my-relays" className="w-full">
          <TabsList className="grid w-full grid-cols-2 bg-white/5 border border-white/10 mb-3">
            <TabsTrigger value="my-relays" className="data-[state=active]:bg-white/10 data-[state=active]:text-white data-[state=inactive]:text-gray-300 text-xs sm:text-base py-2 px-1 sm:px-3">
              Relays ({relays?.length || 0})
            </TabsTrigger>
            <TabsTrigger value="all-relays" className="data-[state=active]:bg-white/10 data-[state=active]:text-white data-[state=inactive]:text-gray-300 text-xs sm:text-base py-2 px-1 sm:px-3">
              All Relays ({allRelays?.length || 0})
            </TabsTrigger>
          </TabsList>

          {/* My Relays Tab */}
          <TabsContent value="my-relays" className="space-y-3 sm:space-y-4 max-h-[60vh] overflow-auto">
            {/* Add New Relay Section */}
            <div className="flex gap-2 p-3 bg-white/5 rounded-lg border border-white/10">
              <Input
                placeholder="Enter relay URL (e.g., relay.example.com)"
                value={newRelayUrl}
                onChange={(e) => setNewRelayUrl(e.target.value)}
                className="flex-1 bg-white/5 border-white/10 text-white placeholder:text-gray-400"
                onKeyPress={(e) => e.key === 'Enter' && handleAddRelay()}
              />
              <Button
                type="button"
                onClick={handleAddRelay}
                disabled={!newRelayUrl.trim() || isAddingRelay}
                className="bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 border border-orange-500/30"
              >
                {isAddingRelay ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                Add
              </Button>
            </div>

            {isAnyOperationPending ? (
              <div className="space-y-3">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="flex items-center justify-between p-3 bg-white/5 rounded-lg border border-white/10">
                    <div className="flex items-center gap-3">
                      <Skeleton className="w-4 h-4 rounded" />
                      <Skeleton className="h-4 w-48" />
                    </div>
                    <div className="flex gap-2">
                      <Skeleton className="h-6 w-12 rounded-full" />
                      <Skeleton className="h-6 w-12 rounded-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : relays && relays.length > 0 ? (
              <div className="space-y-2 sm:space-y-3 overflow-y-auto px-1 sm:px-0 flex-1">
                {relays.map((relay, index) => (
                  <div key={index} className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-3 bg-white/5 rounded-lg border border-white/10 hover:bg-white/10 transition-colors">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <Server className="w-4 h-4 text-purple-400 flex-shrink-0" />
                      <span className="text-white/80 text-sm font-mono truncate">
                        {relay.url}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0 mt-2 sm:mt-0 ml-6 sm:ml-0">
                      {/* Toggleable Read Badge */}
                      <button
                        type="button"
                        onClick={() => handleTogglePermission(relay.url, 'read')}
                        disabled={togglingRelays.has(relay.url)}
                        className={`px-2 py-1 rounded-full text-xs font-medium transition-all duration-200 flex items-center gap-1 ${relay.read
                          ? 'bg-green-500/20 text-green-300 border border-green-500/30 hover:bg-green-500/30'
                          : 'bg-white/5 text-white/40 border border-white/10 hover:bg-white/10 hover:text-white/60'
                          } ${togglingRelays.has(relay.url) ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        {togglingRelays.has(relay.url) ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : null}
                        Read
                      </button>

                      {/* Toggleable Write Badge */}
                      <button
                        type="button"
                        onClick={() => handleTogglePermission(relay.url, 'write')}
                        disabled={togglingRelays.has(relay.url)}
                        className={`px-2 py-1 rounded-full text-xs font-medium transition-all duration-200 flex items-center gap-1 ${relay.write
                          ? 'bg-orange-500/20 text-orange-300 border border-orange-500/30 hover:bg-orange-500/30'
                          : 'bg-white/5 text-white/40 border border-white/10 hover:bg-white/10 hover:text-white/60'
                          } ${togglingRelays.has(relay.url) ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        {togglingRelays.has(relay.url) ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : null}
                        Write
                      </button>

                      {/* Remove Button */}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => openConfirmDialog(relay)}
                        className="h-8 w-8 p-0 text-white/40 hover:text-red-400 hover:bg-red-500/10"
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Network className="w-12 h-12 mx-auto mb-4 text-white/30" />
                <p className="text-gray-300 mb-2">No relays configured</p>
                <p className="text-gray-400 text-sm">
                  Add your preferred relays above to get started. They will be saved to your NIP-65 relay list.
                </p>
              </div>
            )}
          </TabsContent>

          {/* All Relays Tab */}
          <TabsContent value="all-relays" className="max-h-[60vh] overflow-auto">
            <div className="mt-2 space-y-3">
              {isLoadingAllRelays ? (
                <div className="flex items-center justify-center h-32">
                  <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin mr-3"></div>
                  <span className="text-gray-300">Loading relay data...</span>
                </div>
              ) : (
                <div className="space-y-3 px-1 sm:px-3">
                  {/* Summary Statistics */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3 p-2 sm:p-4 border border-white/20 rounded-lg bg-white/5 mt-1">
                    <div className="text-center p-1">
                      <div className="text-xl sm:text-2xl font-bold text-blue-400">{allRelays?.length || 0}</div>
                      <div className="text-xs sm:text-sm text-gray-300">Total Relays</div>
                    </div>
                    <div className="text-center p-1">
                      <div className="text-xl sm:text-2xl font-bold text-green-400">{totalCountries}</div>
                      <div className="text-xs sm:text-sm text-gray-300">Countries</div>
                    </div>
                    <div className="text-center col-span-2 sm:col-span-1 mt-2 sm:mt-0 p-1">
                      <div className="text-xl sm:text-2xl font-bold text-purple-400">{relays?.length || 0}</div>
                      <div className="text-xs sm:text-sm text-gray-300">In My List</div>
                    </div>
                  </div>

                  {/* Relays by Country */}
                  <div className="space-y-3 sm:space-y-4">
                    <h3 className="text-sm sm:text-lg font-semibold mb-2 sm:mb-4 text-white">Relays by Location</h3>
                    {Object.entries(groupedRelays)
                      .sort(([, a], [, b]) => b.length - a.length)
                      .map(([country, countryRelays]) => (
                        <div key={country} className="border border-white/20 rounded-lg p-2 sm:p-4 bg-white/5 overflow-hidden">
                          <div className="flex flex-wrap items-center gap-1 sm:gap-2 mb-2 sm:mb-3">
                            <Globe className="w-4 h-4 text-blue-400" />
                            <h4 className="font-semibold text-white text-sm sm:text-base">{country}</h4>
                            <Badge variant="outline" className="ml-auto text-gray-200 border-gray-500 bg-white/5 whitespace-nowrap text-xs">
                              {countryRelays.length} relay{countryRelays.length !== 1 ? 's' : ''}
                            </Badge>
                          </div>

                          <div className="grid gap-2">
                            {countryRelays.map((relay, index) => {
                              const isInUserList = relays?.some(r => r.url === relay.url);

                              return (
                                <div
                                  key={`${relay.url}-${index}`}
                                  className="flex flex-col p-2 sm:p-3 border border-white/10 rounded bg-white/5 hover:bg-white/10 transition-colors overflow-hidden"
                                >
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1 sm:gap-2">
                                      <Globe className="w-4 h-4 text-blue-400 flex-shrink-0" />
                                      <div className="font-mono text-xs sm:text-sm truncate text-gray-200 max-w-[75vw] sm:max-w-full">
                                        {relay.url.startsWith('wss://') ? relay.url : `wss://${relay.url}`}
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-1 mt-1 ml-4 sm:ml-6">
                                      {relay.city && (
                                        <div className="flex items-center gap-1 text-[10px] sm:text-xs text-gray-400">
                                          <MapPin className="w-3 h-3" />
                                          {relay.city}
                                        </div>
                                      )}
                                      {/* Location coordinates - visible on all screens now */}
                                      <div className="flex items-center gap-1 sm:gap-2 text-[10px] sm:text-xs text-gray-400">
                                        <span>{Math.abs(relay.lat).toFixed(2)}°{relay.lat >= 0 ? 'N' : 'S'}</span>
                                        <span>{Math.abs(relay.lng).toFixed(2)}°{relay.lng >= 0 ? 'E' : 'W'}</span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1 sm:gap-2 mt-2 sm:mt-3 justify-end flex-wrap">
                                    {/* Quick Connect Button - Opens Relay Viewer Panel */}
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        // Close modal and open relay viewer panel
                                        onClose();
                                        // Dispatch event to open relay panel
                                        window.dispatchEvent(new CustomEvent('openRelayPanel', {
                                          detail: { relayUrl: relay.url }
                                        }));
                                      }}
                                      className="bg-blue-500/20 text-blue-300 border-blue-500/30 hover:bg-blue-500/30 h-7 sm:h-8 px-1 sm:px-3 text-xs sm:text-sm"
                                      title="Open relay viewer"
                                    >
                                      <Globe className="w-3 h-3" />
                                      <span className="ml-1 hidden sm:inline">View</span>
                                    </Button>

                                    {/* Add/Remove Relay Button */}
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={async () => {
                                        if (isInUserList) {
                                          await removeRelay(relay.url);
                                        } else {
                                          // Add relay with default permissions
                                          await updateRelayList([...(relays || []), { url: relay.url, read: true, write: true }]);
                                        }
                                      }}
                                      disabled={isAnyOperationPending}
                                      className={`h-7 sm:h-8 px-1 sm:px-3 text-xs ${isInUserList
                                        ? 'text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-red-500/20'
                                        : 'text-green-400 hover:text-green-300 hover:bg-green-500/10 border border-green-500/20'
                                        }`}
                                    >
                                      {isInUserList ? 'Remove' : 'Add'}
                                    </Button>
                                  </div>
                                </div>
                              );
                            })}

                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>

        {/* Custom Confirmation Dialog - overlays within the main dialog */}
        {showConfirmDialog && (
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 rounded-lg">
            <div className="bg-gray-900/95 backdrop-blur-md border border-white/10 rounded-lg p-6 max-w-md w-full mx-4">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0">
                  <AlertTriangle className="w-6 h-6 text-orange-400 mt-1" />
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-white mb-2">Remove Relay</h3>
                  <p className="text-white/70 text-sm mb-4">
                    Are you sure you want to remove "{relayToRemove?.url}" from your relay list? This action will update your NIP-65 event.
                  </p>
                  <div className="flex gap-2 justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={cancelRemove}
                      disabled={isRemoving}
                      className="bg-white/10 text-white hover:bg-white/20 border-white/20"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      onClick={handleRemoveRelay}
                      disabled={isRemoving}
                      className="bg-red-500/20 text-red-300 hover:bg-red-500/30 border border-red-500/30 min-w-[100px]"
                    >
                      {isRemoving ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Removing...
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-4 h-4 mr-2" />
                          Remove
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}