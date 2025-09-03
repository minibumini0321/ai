/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, ChangeEvent, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { generateStyledImage } from './services/geminiService';
import PolaroidCard from './components/PolaroidCard';
import { createAlbumPage } from './lib/albumUtils';
import Footer from './components/Footer';

const STYLES = ['学院风', '甜酷风', 'Y2K千禧风', '新中式', '知识分子风', '运动休闲风'];

const PROMPT_BASE = "请为照片中的人物设计一套{style}风格的OOTD（今日穿搭）。**最重要的是，请务务必保持人物的面部特征、发型和体型与原图高度一致，要确保看起来是同一个人换了不同的衣服**。穿搭需要符合以下描述：{description}。请生成一张风格鲜明、细节丰富、人物清晰的高清真实感照片。";

const STYLE_DESCRIPTIONS: Record<string, string> = {
    '学院风': '经典格纹短裙、乐福鞋、针织开衫或V领毛衣，搭配白衬衫，展现青春活力的校园感。',
    '甜酷风': '可以是工装裤搭配短款上衣，或是碎花连衣裙搭配马丁靴，用金属配饰或链条增加酷感，甜美与帅气的碰撞。',
    'Y2K千禧风': '鲜艳的色彩、低腰裤、紧身短款上衣、串珠配饰和未来感的墨镜。整体风格大胆、乐观、复古又前卫。',
    '新中式': '将旗袍、盘扣、水墨印花等传统元素与现代剪裁结合，如立领衬衫搭配阔腿裤，或是改良款的马面裙。展现东方韵味与现代审美的融合。',
    '知识分子风': '简约干净的配色，如黑白灰、大地色系。注重材质和剪裁，例如高领羊毛衫、直筒西裤、长款风衣和金丝边眼镜，营造一种沉静、优雅的氛围。',
    '运动休闲风': '舒适的卫衣、运动裤、棒球帽和时髦的运动鞋。可以将运动单品与日常服装混搭，打造毫不费力的时尚感。',
};


const POSITIONS = [
    { top: '5%', left: '10%', rotate: -8 },
    { top: '15%', left: '60%', rotate: 5 },
    { top: '45%', left: '5%', rotate: 3 },
    { top: '2%', left: '35%', rotate: 10 },
    { top: '40%', left: '70%', rotate: -12 },
    { top: '50%', left: '38%', rotate: -3 },
];

const GHOST_POLAROIDS_CONFIG = [
  { initial: { x: "-150%", y: "-100%", rotate: -30 }, transition: { delay: 0.2 } },
  { initial: { x: "150%", y: "-80%", rotate: 25 }, transition: { delay: 0.4 } },
  { initial: { x: "-120%", y: "120%", rotate: 45 }, transition: { delay: 0.6 } },
  { initial: { x: "180%", y: "90%", rotate: -20 }, transition: { delay: 0.8 } },
  { initial: { x: "0%", y: "-200%", rotate: 0 }, transition: { delay: 0.5 } },
  { initial: { x: "100%", y: "150%", rotate: 10 }, transition: { delay: 0.3 } },
];


type ImageStatus = 'pending' | 'done' | 'error';
interface GeneratedImage {
    status: ImageStatus;
    url?: string;
    error?: string;
}

const primaryButtonClasses = "font-zcool text-xl text-center text-black bg-yellow-400 py-3 px-8 rounded-sm transform transition-transform duration-200 hover:scale-105 hover:-rotate-2 hover:bg-yellow-300 shadow-[2px_2px_0px_2px_rgba(0,0,0,0.2)]";
const secondaryButtonClasses = "font-zcool text-xl text-center text-white bg-white/10 backdrop-blur-sm border-2 border-white/80 py-3 px-8 rounded-sm transform transition-transform duration-200 hover:scale-105 hover:rotate-2 hover:bg-white hover:text-black";

const useMediaQuery = (query: string) => {
    const [matches, setMatches] = useState(false);
    useEffect(() => {
        const media = window.matchMedia(query);
        if (media.matches !== matches) {
            setMatches(media.matches);
        }
        const listener = () => setMatches(media.matches);
        window.addEventListener('resize', listener);
        return () => window.removeEventListener('resize', listener);
    }, [matches, query]);
    return matches;
};

function App() {
    const [uploadedImage, setUploadedImage] = useState<string | null>(null);
    const [generatedImages, setGeneratedImages] = useState<Record<string, GeneratedImage>>({});
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isDownloading, setIsDownloading] = useState<boolean>(false);
    const [appState, setAppState] = useState<'idle' | 'image-uploaded' | 'generating' | 'results-shown'>('idle');
    const dragAreaRef = useRef<HTMLDivElement>(null);
    const isMobile = useMediaQuery('(max-width: 768px)');


    const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            const reader = new FileReader();
            reader.onloadend = () => {
                setUploadedImage(reader.result as string);
                setAppState('image-uploaded');
                setGeneratedImages({}); // Clear previous results
            };
            reader.readAsDataURL(file);
        }
    };

    const handleGenerateClick = async () => {
        if (!uploadedImage) return;

        setIsLoading(true);
        setAppState('generating');
        
        const initialImages: Record<string, GeneratedImage> = {};
        STYLES.forEach(style => {
            initialImages[style] = { status: 'pending' };
        });
        setGeneratedImages(initialImages);

        // Process styles sequentially to avoid hitting rate limits
        for (const style of STYLES) {
            try {
                const description = STYLE_DESCRIPTIONS[style];
                const prompt = PROMPT_BASE.replace('{style}', style).replace('{description}', description);
                const resultUrl = await generateStyledImage(uploadedImage, prompt, style);
                setGeneratedImages(prev => ({
                    ...prev,
                    [style]: { status: 'done', url: resultUrl },
                }));
            } catch (err) {
                const errorMessage = err instanceof Error ? err.message : "发生未知错误。";
                setGeneratedImages(prev => ({
                    ...prev,
                    [style]: { status: 'error', error: errorMessage },
                }));
                console.error(`为 ${style} 生成图片失败:`, err);
            }
        }

        setIsLoading(false);
        setAppState('results-shown');
    };

    const handleRegenerateStyle = async (style: string) => {
        if (!uploadedImage) return;

        if (generatedImages[style]?.status === 'pending') {
            return;
        }
        
        console.log(`正在为 ${style} 重新生成图片...`);

        setGeneratedImages(prev => ({
            ...prev,
            [style]: { status: 'pending' },
        }));

        try {
            const description = STYLE_DESCRIPTIONS[style];
            const prompt = PROMPT_BASE.replace('{style}', style).replace('{description}', description);
            const resultUrl = await generateStyledImage(uploadedImage, prompt, style);
            setGeneratedImages(prev => ({
                ...prev,
                [style]: { status: 'done', url: resultUrl },
            }));
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : "发生未知错误。";
            setGeneratedImages(prev => ({
                ...prev,
                [style]: { status: 'error', error: errorMessage },
            }));
            console.error(`为 ${style} 重新生成图片失败:`, err);
        }
    };
    
    const handleReset = () => {
        setUploadedImage(null);
        setGeneratedImages({});
        setAppState('idle');
    };

    const handleDownloadIndividualImage = (style: string) => {
        const image = generatedImages[style];
        if (image?.status === 'done' && image.url) {
            const link = document.createElement('a');
            link.href = image.url;
            link.download = `ai-ootd-${style}.jpg`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }
    };

    const handleDownloadAlbum = async () => {
        setIsDownloading(true);
        try {
            const imageData = Object.entries(generatedImages)
                .filter(([, image]) => image.status === 'done' && image.url)
                .reduce((acc, [style, image]) => {
                    acc[style] = image!.url!;
                    return acc;
                }, {} as Record<string, string>);
            
            const successfulImagesCount = Object.keys(imageData).length;

            if (successfulImagesCount === 0) {
                 alert("没有可以打包的图片哦，请先生成一些造型吧！");
                 return;
            }

            if (successfulImagesCount < STYLES.length) {
                const userConfirmed = window.confirm(`只有 ${successfulImagesCount} 张图片生成成功了，要继续打包吗？`);
                if (!userConfirmed) {
                    return;
                }
            }

            const albumDataUrl = await createAlbumPage(imageData);

            const link = document.createElement('a');
            link.href = albumDataUrl;
            link.download = '我的AI穿搭日记.jpg';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

        } catch (error) {
            console.error("创建或下载相册失败:", error);
            alert("抱歉，创建相册时出错啦，请再试一次吧。");
        } finally {
            setIsDownloading(false);
        }
    };

    return (
        <main className="bg-black text-neutral-200 min-h-screen w-full flex flex-col items-center justify-center p-4 pb-24 overflow-hidden relative">
            <div className="absolute top-0 left-0 w-full h-full bg-grid-white/[0.05]"></div>
            
            <div className="z-10 flex flex-col items-center justify-center w-full h-full flex-1 min-h-0">
                <div className="text-center mb-10">
                    <h1 className="text-6xl md:text-8xl font-zcool font-bold text-neutral-100">AI 穿搭秀</h1>
                    <p className="font-zcool text-neutral-300 mt-2 text-xl tracking-wide">上传你的照片，AI 为你生成百变 OOTD！</p>
                </div>

                {appState === 'idle' && (
                     <div className="relative flex flex-col items-center justify-center w-full">
                        {GHOST_POLAROIDS_CONFIG.map((config, index) => (
                             <motion.div
                                key={index}
                                className="absolute w-80 h-[26rem] rounded-md p-4 bg-neutral-100/10 blur-sm"
                                initial={config.initial}
                                animate={{
                                    x: "0%", y: "0%", rotate: (Math.random() - 0.5) * 20,
                                    scale: 0,
                                    opacity: 0,
                                }}
                                transition={{
                                    ...config.transition,
                                    ease: "circOut",
                                    duration: 2,
                                }}
                            />
                        ))}
                        <motion.div
                             initial={{ opacity: 0, scale: 0.8 }}
                             animate={{ opacity: 1, scale: 1 }}
                             transition={{ delay: 2, duration: 0.8, type: 'spring' }}
                             className="flex flex-col items-center"
                        >
                            <label htmlFor="file-upload" className="cursor-pointer group transform hover:scale-105 transition-transform duration-300">
                                 <PolaroidCard 
                                     caption="点击上传照片"
                                     status="done"
                                     aria-label="宝丽来相框，点击上传照片"
                                 />
                            </label>
                            <input id="file-upload" type="file" className="hidden" accept="image/png, image/jpeg, image/webp" onChange={handleImageUpload} />
                            <p className="mt-8 font-zcool text-neutral-500 text-center max-w-xs text-lg">
                                点一下，开启你的专属线上试衣间！
                            </p>
                        </motion.div>
                    </div>
                )}

                {appState === 'image-uploaded' && uploadedImage && (
                    <div className="flex flex-col items-center gap-6">
                         <PolaroidCard 
                            imageUrl={uploadedImage} 
                            caption="你的照片" 
                            status="done"
                            aria-label="你上传的照片"
                         />
                         <div className="flex items-center gap-4 mt-4">
                            <button onClick={handleReset} className={secondaryButtonClasses}>
                                换张照片
                            </button>
                            <button onClick={handleGenerateClick} className={primaryButtonClasses}>
                                一键变装
                            </button>
                         </div>
                    </div>
                )}

                {(appState === 'generating' || appState === 'results-shown') && (
                     <>
                        {isMobile ? (
                            <div className="w-full max-w-sm flex-1 overflow-y-auto mt-4 space-y-8 p-4">
                                {STYLES.map((style) => (
                                    <div key={style} className="flex justify-center">
                                         <PolaroidCard
                                            caption={style}
                                            status={generatedImages[style]?.status || 'pending'}
                                            imageUrl={generatedImages[style]?.url}
                                            error={generatedImages[style]?.error}
                                            onShake={handleRegenerateStyle}
                                            onDownload={handleDownloadIndividualImage}
                                            isMobile={isMobile}
                                            aria-label={`AI 生成的 ${style} 风格穿搭照片`}
                                        />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div ref={dragAreaRef} className="relative w-full max-w-5xl h-[600px] mt-4">
                                {STYLES.map((style, index) => {
                                    const { top, left, rotate } = POSITIONS[index];
                                    return (
                                        <motion.div
                                            key={style}
                                            className="absolute cursor-grab active:cursor-grabbing"
                                            style={{ top, left }}
                                            initial={{ opacity: 0, scale: 0.5, y: 100, rotate: 0 }}
                                            animate={{ 
                                                opacity: 1, 
                                                scale: 1, 
                                                y: 0,
                                                rotate: `${rotate}deg`,
                                            }}
                                            transition={{ type: 'spring', stiffness: 100, damping: 20, delay: index * 0.15 }}
                                        >
                                            <PolaroidCard 
                                                dragConstraintsRef={dragAreaRef}
                                                caption={style}
                                                status={generatedImages[style]?.status || 'pending'}
                                                imageUrl={generatedImages[style]?.url}
                                                error={generatedImages[style]?.error}
                                                onShake={handleRegenerateStyle}
                                                onDownload={handleDownloadIndividualImage}
                                                isMobile={isMobile}
                                                aria-label={`AI 生成的 ${style} 风格穿搭照片`}
                                            />
                                        </motion.div>
                                    );
                                })}
                            </div>
                        )}
                         <div className="h-20 mt-4 flex items-center justify-center">
                            {appState === 'results-shown' && (
                                <div className="flex flex-col sm:flex-row items-center gap-4">
                                    <button 
                                        onClick={handleDownloadAlbum} 
                                        disabled={isDownloading} 
                                        className={`${primaryButtonClasses} disabled:opacity-50 disabled:cursor-not-allowed`}
                                    >
                                        {isDownloading ? '正在打包...' : '打包所有造型'}
                                    </button>
                                    <button onClick={handleReset} className={secondaryButtonClasses}>
                                        重新开始
                                    </button>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>
            <Footer />
        </main>
    );
}

export default App;