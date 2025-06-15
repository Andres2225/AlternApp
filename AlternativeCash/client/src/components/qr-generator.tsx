import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Share, Download, Copy } from "lucide-react";

interface QRGeneratorProps {
  user: {
    enrollmentNumber: string;
    name: string;
  };
}

export default function QRGenerator({ user }: QRGeneratorProps) {
  const { toast } = useToast();
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  // Generate QR code using qrcode library (would need to be installed)
  // For now, we'll use a simple data URL approach
  const generateQR = async () => {
    try {
      // In a real implementation, you would use a QR code library like 'qrcode'
      // For now, we'll create a simple QR representation
      const qrData = user.enrollmentNumber;
      
      // This would be replaced with actual QR code generation
      // const QRCode = require('qrcode');
      // const dataUrl = await QRCode.toDataURL(qrData);
      // setQrDataUrl(dataUrl);
      
      // Placeholder for QR code generation
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      canvas.width = 200;
      canvas.height = 200;
      
      if (ctx) {
        // Simple placeholder pattern
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, 200, 200);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(10, 10, 180, 180);
        ctx.fillStyle = '#000000';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(qrData, 100, 100);
        
        // Add some QR-like pattern
        for (let i = 0; i < 20; i++) {
          for (let j = 0; j < 20; j++) {
            if ((i + j) % 3 === 0) {
              ctx.fillRect(i * 9 + 10, j * 9 + 10, 8, 8);
            }
          }
        }
        
        setQrDataUrl(canvas.toDataURL());
      }
    } catch (error) {
      console.error('Error generating QR code:', error);
      toast({
        title: "Error",
        description: "No se pudo generar el código QR",
        variant: "destructive",
      });
    }
  };

  // Generate QR on component mount
  useState(() => {
    generateQR();
  });

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: `QR de ${user.name}`,
          text: `Mi matrícula es ${user.enrollmentNumber}`,
          url: window.location.href,
        });
      } else {
        // Fallback: copy to clipboard
        await navigator.clipboard.writeText(user.enrollmentNumber);
        toast({
          title: "Copiado",
          description: "Matrícula copiada al portapapeles",
        });
      }
    } catch (error) {
      console.error('Error sharing:', error);
      toast({
        title: "Error",
        description: "No se pudo compartir",
        variant: "destructive",
      });
    }
  };

  const handleDownload = () => {
    if (qrDataUrl) {
      const link = document.createElement('a');
      link.download = `qr_${user.enrollmentNumber}.png`;
      link.href = qrDataUrl;
      link.click();
      
      toast({
        title: "Descargado",
        description: "Código QR guardado en tus descargas",
      });
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(user.enrollmentNumber);
      toast({
        title: "Copiado",
        description: "Matrícula copiada al portapapeles",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo copiar",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="text-center">
      <Card className="bg-white p-8 rounded-2xl shadow-lg border border-gray-100 mb-6">
        {/* QR Code Display */}
        <div className="w-48 h-48 mx-auto mb-4 border-2 border-gray-200 rounded-xl flex items-center justify-center">
          {qrDataUrl ? (
            <img 
              src={qrDataUrl} 
              alt="Código QR" 
              className="w-full h-full object-contain rounded-lg"
            />
          ) : (
            <div className="text-center">
              <QrCode className="h-16 w-16 text-gray-400 mx-auto mb-2" />
              <p className="text-sm text-gray-500">Generando QR...</p>
            </div>
          )}
        </div>
        
        <p className="text-lg font-bold text-gray-900 mb-2">{user.enrollmentNumber}</p>
        <p className="text-sm text-gray-600 mb-4">{user.name}</p>
        <p className="text-sm text-gray-500">Comparte este código para recibir dinero</p>
      </Card>

      <div className="grid grid-cols-3 gap-3">
        <Button
          onClick={handleShare}
          className="bg-red-600 text-white py-3 rounded-xl font-semibold hover:bg-red-700 transition-colors flex flex-col items-center space-y-1 h-auto"
        >
          <Share className="h-5 w-5" />
          <span className="text-xs">Compartir</span>
        </Button>
        
        <Button
          onClick={handleDownload}
          variant="outline"
          className="border border-gray-300 text-gray-700 py-3 rounded-xl font-semibold hover:bg-gray-50 transition-colors flex flex-col items-center space-y-1 h-auto"
        >
          <Download className="h-5 w-5" />
          <span className="text-xs">Descargar</span>
        </Button>
        
        <Button
          onClick={handleCopy}
          variant="outline"
          className="border border-gray-300 text-gray-700 py-3 rounded-xl font-semibold hover:bg-gray-50 transition-colors flex flex-col items-center space-y-1 h-auto"
        >
          <Copy className="h-5 w-5" />
          <span className="text-xs">Copiar</span>
        </Button>
      </div>
    </div>
  );
}
