import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { ArrowLeft, LogOut, Loader2, Search, Copy, Check, FolderOpen, Image as ImageIcon, Grid3X3, List } from "lucide-react";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";

// Every image in the project is discovered automatically, so new files appear here without editing a list.
const assetModules = import.meta.glob<string>('/src/assets/**/*.{jpg,jpeg,png,svg,gif,webp,avif}', { eager: true, import: 'default', query: '?url' });
const publicModules = import.meta.glob<string>('/public/**/*.{jpg,jpeg,png,svg,gif,webp,avif,ico}', { eager: true, import: 'default', query: '?url' });
const pointerModules = import.meta.glob<{ url: string; original_filename?: string; content_type?: string }>('/src/assets/**/*.asset.json', { eager: true, import: 'default' });

const CATEGORY_LABELS: Record<string, string> = {
  "public": "Public / OG",
  "assets": "General",
  "logos": "Logos",
  "photos/portraits": "Portraits",
  "photos/shoreditch": "Shoreditch",
  "photos/workshop": "Workshop",
  "photos": "Photos",
  "notion-mock": "Notion Mocks",
  "build-icons": "Build Icons",
  "tool-logos": "Tool Logos",
  "proposal": "Proposal",
  "proposal/icons": "Proposal Icons",
};

type CategoryKey = string;

interface ImageItem {
  name: string;
  path: string;
  src: string;
  importPath?: string;
  category: CategoryKey;
  categoryLabel: string;
  cdn?: boolean;
}

const labelFor = (key: string) =>
  CATEGORY_LABELS[key] ?? key.split("/").map((p) => p.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase())).join(" / ");

const buildImages = (): ImageItem[] => {
  const items: ImageItem[] = [];
  const add = (path: string, src: string, folderKey: string, extra: Partial<ImageItem> = {}) => {
    items.push({ name: path.split("/").pop()!.replace(/\.asset\.json$/, ""), path, src, category: folderKey, categoryLabel: labelFor(folderKey), ...extra });
  };
  const assetPaths = new Set(Object.keys(assetModules));
  for (const [path, url] of Object.entries(assetModules)) {
    // Skip auto-generated .webp twins of an existing jpg/png
    if (path.endsWith(".webp") && ["jpg", "jpeg", "png"].some((e) => assetPaths.has(path.replace(/\.webp$/, `.${e}`)))) continue;
    const rel = path.replace("/src/assets/", "");
    const folder = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "assets";
    add(path, url, folder, { importPath: path.replace("/src/", "@/") });
  }
  for (const [path, ptr] of Object.entries(pointerModules)) {
    if (!ptr?.url || (ptr.content_type && !ptr.content_type.startsWith("image/"))) continue;
    const rel = path.replace("/src/assets/", "");
    const folder = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "assets";
    add(path, ptr.url, folder, { importPath: path.replace("/src/", "@/"), cdn: true });
  }
  for (const path of Object.keys(publicModules)) {
    const servedPath = path.replace(/^\/public/, "");
    add(servedPath, servedPath, "public");
  }
  return items.sort((x, y) => x.category.localeCompare(y.category) || x.name.localeCompare(y.name, undefined, { numeric: true }));
};

const ALL_IMAGES = buildImages();
const CATEGORY_COUNTS = ALL_IMAGES.reduce<Record<string, number>>((acc, i) => ((acc[i.category] = (acc[i.category] ?? 0) + 1), acc), {});

const ImageLibraryPage = () => {
  const navigate = useNavigate();
  const { user, loading: authLoading, isAdmin, signOut } = useAdminAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<CategoryKey | "all">("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<ImageItem | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/admin/login");
    } else if (!authLoading && user && !isAdmin) {
      toast.error("You don't have admin access");
      signOut();
      navigate("/admin/login");
    }
  }, [authLoading, user, isAdmin, navigate, signOut]);

  // Flatten all images with category info
  const allImages = ALL_IMAGES;

  // Filter images based on search and category
  const filteredImages = allImages.filter((img) => {
    const matchesSearch = img.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      img.categoryLabel.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = activeCategory === "all" || img.category === activeCategory;
    return matchesSearch && matchesCategory;
  });

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPath(text);
      toast.success("Copied to clipboard");
      setTimeout(() => setCopiedPath(null), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  };

  const getImageSrc = (img: ImageItem) => img.src;

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Link to="/admin">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold">Image Library</h1>
              <p className="text-muted-foreground">
                Browse and manage project images ({allImages.length} total)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">{user.email}</span>
            <Button variant="outline" size="icon" onClick={signOut}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Search and filters */}
        <div className="flex flex-col md:flex-row gap-4 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search images..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="flex gap-2">
            <Button
              variant={viewMode === "grid" ? "default" : "outline"}
              size="icon"
              onClick={() => setViewMode("grid")}
            >
              <Grid3X3 className="h-4 w-4" />
            </Button>
            <Button
              variant={viewMode === "list" ? "default" : "outline"}
              size="icon"
              onClick={() => setViewMode("list")}
            >
              <List className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Category tabs */}
        <div className="flex gap-2 mb-6 flex-wrap">
          <Button
            variant={activeCategory === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveCategory("all")}
          >
            <FolderOpen className="h-4 w-4 mr-2" />
            All ({allImages.length})
          </Button>
          {Object.entries(CATEGORY_COUNTS).map(([key, count]) => (
            <Button
              key={key}
              variant={activeCategory === key ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveCategory(key)}
            >
              {labelFor(key)} ({count})
            </Button>
          ))}
        </div>

        {/* Results count */}
        {searchQuery && (
          <p className="text-sm text-muted-foreground mb-4">
            Showing {filteredImages.length} of {allImages.length} images
          </p>
        )}

        {/* Image grid/list */}
        {viewMode === "grid" ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {filteredImages.map((img) => (
              <Card
                key={img.path}
                className="group cursor-pointer overflow-hidden hover:ring-2 hover:ring-primary transition-all"
                onClick={() => setSelectedImage(img)}
              >
                <div className="aspect-square relative bg-muted">
                  <img
                    src={getImageSrc(img)}
                    alt={img.name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <ImageIcon className="h-6 w-6 text-white" />
                  </div>
                </div>
                <CardContent className="p-2">
                  <p className="text-xs truncate font-medium">{img.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{img.categoryLabel}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredImages.map((img) => (
              <Card
                key={img.path}
                className="group cursor-pointer hover:ring-2 hover:ring-primary transition-all"
                onClick={() => setSelectedImage(img)}
              >
                <CardContent className="p-3 flex items-center gap-4">
                  <div className="w-16 h-16 flex-shrink-0 rounded overflow-hidden bg-muted">
                    <img
                      src={getImageSrc(img)}
                      alt={img.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{img.name}</p>
                    <p className="text-sm text-muted-foreground">{img.categoryLabel}</p>
                    <code className="text-xs bg-muted px-1.5 py-0.5 rounded">
                      {img.importPath || img.path}
                    </code>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      copyToClipboard(img.importPath || img.path);
                    }}
                  >
                    {copiedPath === (img.importPath || img.path) ? (
                      <Check className="h-4 w-4 text-green-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {filteredImages.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            No images found matching your search.
          </div>
        )}

        {/* Image detail dialog */}
        <Dialog open={!!selectedImage} onOpenChange={() => setSelectedImage(null)}>
          <DialogContent className="max-w-3xl">
            {selectedImage && (
              <div className="space-y-4">
                <div className="aspect-video bg-muted rounded-lg overflow-hidden">
                  <img
                    src={getImageSrc(selectedImage)}
                    alt={selectedImage.name}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <h3 className="font-semibold text-lg">{selectedImage.name}</h3>
                    <p className="text-sm text-muted-foreground">{selectedImage.categoryLabel}</p>
                  </div>
                  
                  <div className="space-y-2">
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">File Path</label>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 text-sm bg-muted px-3 py-2 rounded overflow-x-auto">
                          {selectedImage.path}
                        </code>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copyToClipboard(selectedImage.path)}
                        >
                          {copiedPath === selectedImage.path ? (
                            <Check className="h-4 w-4 text-green-500" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </div>
                    
                    {selectedImage.importPath && (
                      <div>
                        <label className="text-xs text-muted-foreground block mb-1">Import Path</label>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 text-sm bg-muted px-3 py-2 rounded overflow-x-auto">
                            {selectedImage.importPath}
                          </code>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => copyToClipboard(selectedImage.importPath!)}
                          >
                            {copiedPath === selectedImage.importPath ? (
                              <Check className="h-4 w-4 text-green-500" />
                            ) : (
                              <Copy className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </div>
                    )}

                    {selectedImage.importPath && (
                      <div>
                        <label className="text-xs text-muted-foreground block mb-1">Usage Example</label>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 text-sm bg-muted px-3 py-2 rounded overflow-x-auto whitespace-pre">
{`import img from "${selectedImage.importPath}";
<img src={img} alt="${selectedImage.name.replace(/\.[^/.]+$/, "")}" />`}
                          </code>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => copyToClipboard(`import img from "${selectedImage.importPath}";\n<img src={img} alt="${selectedImage.name.replace(/\.[^/.]+$/, "")}" />`)}
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

export default ImageLibraryPage;
