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

export default function QRScanner({ onScanSuccess }: QRScannerProps) {
  const { toast } = useToast();
  const [isScanning, setIsScanning] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const startCamera = async () => {
    try {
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
    setIsScanning(false);
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // In a real implementation, you would use a QR code reading library
      // to process the image file and extract the QR code data
      toast({
        title: "Función no disponible",
        description: "El escaneo desde archivo no está implementado. Usa la entrada manual.",
        variant: "destructive",
      });
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualInput.trim()) {
      // Validate enrollment number format
      if (manualInput.match(/^MAT-\d{4}$/)) {
        onScanSuccess(manualInput.trim());
      } else {
        toast({
          title: "Formato Inválido",
          description: "La matrícula debe tener el formato MAT-0000",
          variant: "destructive",
        });
      }
    }
  };

  // Mock QR detection - in a real app, you would use a QR detection library
  const simulateQRDetection = () => {
    // This is just for demonstration - replace with actual QR detection
    setTimeout(() => {
      if (isScanning) {
        const mockQR = "MAT-0123"; // Mock detected QR
        onScanSuccess(mockQR);
      }
    }, 3000);
  };

  useEffect(() => {
    if (isScanning) {
      simulateQRDetection();
    }
  }, [isScanning]);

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
