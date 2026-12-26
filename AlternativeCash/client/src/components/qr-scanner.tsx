import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Camera, Upload, X } from "lucide-react";

interface QRScannerProps {
  onScanSuccess: (enrollmentNumber: string) => void;
}

interface BarcodeDetectorResult {
  rawValue: string;
}

interface BarcodeDetectorInstance {
  detect(source: CanvasImageSource): Promise<BarcodeDetectorResult[]>;
}

type BarcodeDetectorConstructor = new (options: { formats: string[] }) => BarcodeDetectorInstance;

export default function QRScanner({ onScanSuccess }: QRScannerProps) {
  const { toast } = useToast();
  const [isScanning, setIsScanning] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<BarcodeDetectorInstance | null>(null);
  const scanFrameRef = useRef<number | null>(null);

  const getEnrollmentFromQR = (value: string) => {
    const match = value.match(/\bMAT-\d{4}\b/i);
    return match?.[0].toUpperCase();
  };

  const startCamera = async () => {
    try {
      const Detector = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
      if (!Detector) {
        toast({
          title: "Escáner no compatible",
          description: "Este navegador no admite lectura de QR. Ingresa la matrícula manualmente.",
          variant: "destructive",
        });
        return;
      }
      detectorRef.current = new Detector({ formats: ["qr_code"] });
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: 'environment' // Use back camera if available
        } 
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setIsScanning(true);
      }
    } catch (error) {
      console.error('Error accessing camera:', error);
      toast({
        title: "Error de Cámara",
        description: "No se pudo acceder a la cámara. Usa la entrada manual.",
        variant: "destructive",
      });
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (scanFrameRef.current !== null) {
      cancelAnimationFrame(scanFrameRef.current);
      scanFrameRef.current = null;
    }
    setIsScanning(false);
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const Detector = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
      if (!Detector) {
        toast({
          title: "Escáner no compatible",
          description: "Este navegador no admite lectura de imágenes QR.",
          variant: "destructive",
        });
        return;
      }
      const image = await createImageBitmap(file);
      try {
        const [result] = await new Detector({ formats: ["qr_code"] }).detect(image);
        const enrollment = result && getEnrollmentFromQR(result.rawValue);
        if (enrollment) {
          onScanSuccess(enrollment);
          return;
        }
      } finally {
        image.close();
      }
      toast({
        title: "Código no reconocido",
        description: "La imagen no contiene una matrícula AlternApp válida.",
        variant: "destructive",
      });
    } catch (error) {
      console.error("QR image scan failed:", error);
      toast({
        title: "No se pudo leer la imagen",
        description: "Prueba con una imagen más nítida o ingresa la matrícula manualmente.",
        variant: "destructive",
      });
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualInput.trim()) {
      if (manualInput.trim().match(/^MAT-\d{4}$/i)) {
        onScanSuccess(manualInput.trim().toUpperCase());
      } else {
        toast({
          title: "Formato Inválido",
          description: "La matrícula debe tener el formato MAT-0000",
          variant: "destructive",
        });
      }
    }
  };

  useEffect(() => {
    if (!isScanning || !detectorRef.current) return;
    let cancelled = false;
    const scanFrame = async () => {
      if (cancelled) return;
      const video = videoRef.current;
      if (video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        try {
          const [result] = await detectorRef.current!.detect(video);
          const enrollment = result && getEnrollmentFromQR(result.rawValue);
          if (enrollment) {
            stopCamera();
            onScanSuccess(enrollment);
            return;
          }
        } catch (error) {
          console.error("QR camera scan failed:", error);
        }
      }
      if (!cancelled) scanFrameRef.current = requestAnimationFrame(scanFrame);
    };
    scanFrameRef.current = requestAnimationFrame(scanFrame);
    return () => {
      cancelled = true;
      if (scanFrameRef.current !== null) cancelAnimationFrame(scanFrameRef.current);
    };
  }, [isScanning, onScanSuccess]);

  useEffect(() => {
    return () => {
      stopCamera(); // Cleanup on unmount
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Camera View */}
      {!isScanning ? (
        <Card className="bg-gray-900 rounded-2xl overflow-hidden mb-6">
          <div className="aspect-square bg-gray-800 flex items-center justify-center p-8">
            <div className="text-center text-white">
              <Camera className="h-16 w-16 mx-auto mb-4" />
              <p className="text-lg font-semibold mb-2">Escáner de QR</p>
              <p className="text-sm opacity-75 mb-6">
                Apunta al código QR del destinatario
              </p>
              <Button
                onClick={startCamera}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                <Camera className="h-4 w-4 mr-2" />
                Iniciar Cámara
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="bg-black rounded-2xl overflow-hidden mb-6 relative">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            className="w-full aspect-square object-cover"
          />
          
          {/* Scanning overlay */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-48 h-48 border-4 border-red-500 rounded-xl relative">
              <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-red-500"></div>
              <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-red-500"></div>
              <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-red-500"></div>
              <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-red-500"></div>
            </div>
          </div>
          
          {/* Stop button */}
          <Button
            onClick={stopCamera}
            variant="destructive"
            size="sm"
            className="absolute top-4 right-4 rounded-full p-2"
          >
            <X className="h-4 w-4" />
          </Button>
          
          {/* Instructions */}
          <div className="absolute bottom-4 left-0 right-0 text-center">
            <p className="text-white text-sm bg-black bg-opacity-50 px-4 py-2 rounded-lg mx-4">
              Enfoca el código QR dentro del marco
            </p>
          </div>
        </Card>
      )}

      {/* Alternative Options */}
      <div className="space-y-4">
        {/* Upload from Gallery */}
        <div className="text-center">
          <Label htmlFor="qr-upload" className="cursor-pointer">
            <Button
              type="button"
              variant="outline"
              className="bg-white text-gray-700 py-3 px-6 rounded-xl font-semibold border border-gray-300 hover:bg-gray-50 transition-colors"
              asChild
            >
              <div>
                <Upload className="h-4 w-4 mr-2" />
                Cargar desde Galería
              </div>
            </Button>
          </Label>
          <Input
            id="qr-upload"
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
        </div>

        {/* Manual Input */}
        <Card className="p-4">
          <form onSubmit={handleManualSubmit} className="space-y-4">
            <div>
              <Label className="text-sm font-medium text-gray-700">
                O ingresa la matrícula manualmente
              </Label>
              <Input
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="MAT-0000"
                className="mt-2"
                pattern="MAT-\d{4}"
              />
            </div>
            <Button
              type="submit"
              className="w-full bg-red-600 hover:bg-red-700 text-white"
              disabled={!manualInput.trim()}
            >
              Usar Esta Matrícula
            </Button>
          </form>
        </Card>
      </div>

      {isScanning && (
        <Card className="p-4 bg-blue-50 border-blue-200">
          <p className="text-sm text-blue-800 text-center">
            📷 Escaneando... Mantén el código QR dentro del marco
          </p>
        </Card>
      )}
    </div>
  );
}
