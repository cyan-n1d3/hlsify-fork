document.addEventListener("DOMContentLoaded", () => {
    const initialVideo = document.getElementById("player");
    const streamUrl = window.location.href.split("#")[1];
    const subtitleInput = document.getElementById("subtitle-input");
    
    let hls = null;

    const plyrConfig = {
        controls: [
            'play-large', 'play', 'progress', 'current-time',
            'duration', 'mute', 'volume', 'captions',
            'settings', 'pip', 'airplay', 'fullscreen'
        ],
        settings: ['captions', 'quality', 'speed'],
        captions: { active: true, update: true, language: 'en' },
        quality: { default: 'Auto', options: ['Auto'], forced: true, onChange: null },
        keyboard: { focused: true, global: true },
        iconUrl: 'plyr.svg'
    };

    const player = new Plyr(initialVideo, plyrConfig);
    window.player = player; 

    function loadHls(url) {
        if (hls) {
            hls.destroy();
            hls = null;
        }

        const video = player.media;

        if (Hls.isSupported()) {
            hls = new Hls({
                debug: false,
                enableWorker: true,
                lowLatencyMode: true,
            });

            hls.loadSource(url);
            hls.attachMedia(video);

            hls.on(Hls.Events.MANIFEST_PARSED, () => {
                if (player.playing) player.play();
            });

            hls.on(Hls.Events.LEVEL_LOADED, (event, data) => {
                const availableQualities = hls.levels.map((l) => l.height);
                const uniqueQualities = [...new Set(availableQualities)].sort((a, b) => b - a);
                
                if (!uniqueQualities.includes('Auto')) uniqueQualities.unshift('Auto');

                player.config.quality = {
                    default: 'Auto',
                    options: uniqueQualities,
                    forced: true,
                    onChange: (newQuality) => {
                        if (newQuality === 'Auto') {
                            hls.currentLevel = -1;
                        } else {
                            hls.currentLevel = hls.levels.findIndex((l) => l.height === newQuality);
                        }
                    },
                };
            });

            hls.on(Hls.Events.ERROR, function (event, data) {
                if (data.fatal) {
                    switch (data.type) {
                        case Hls.ErrorTypes.NETWORK_ERROR:
                            hls.startLoad();
                            break;
                        case Hls.ErrorTypes.MEDIA_ERROR:
                            hls.recoverMediaError();
                            break;
                        default:
                            hls.destroy();
                            break;
                    }
                }
            });

        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = url;
        }
    }

    player.on('ready', () => {
        if (document.querySelector('.plyr__custom-upload')) return;

        const uploadBtn = document.createElement('button');
        uploadBtn.type = 'button';
        uploadBtn.className = 'plyr__controls__item plyr__control plyr__custom-upload';
        uploadBtn.setAttribute('data-plyr-tooltip', 'Upload Subtitles');
        uploadBtn.setAttribute('aria-label', 'Upload Subtitles');
        uploadBtn.innerHTML = `
            <svg role="presentation" focusable="false" viewBox="0 0 24 24" fill="currentColor" height="18px" width="18px">
                 <path d="M14,2H6C4.89,2 4,2.89 4,4V20C4,21.11 4.89,22 6,22H18C19.11,22 20,21.11 20,20V8L14,2M11,15V12H9L12,9L15,12H13V15H11Z" />
            </svg>
        `;

        const container = player.elements.container;
        const settingsBtn = container.querySelector('[data-plyr="settings"]');
        
        if (settingsBtn && settingsBtn.parentNode) {
            settingsBtn.parentNode.insertBefore(uploadBtn, settingsBtn);
        } else {
            player.elements.controls.appendChild(uploadBtn);
        }

        uploadBtn.addEventListener('click', () => {
            subtitleInput.click();
        });
    });

    function srtToVtt(srtText) {
        let vtt = "WEBVTT\n\n" + srtText
            .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
            .replace(/\r\n/g, '\n'); 
        return vtt;
    }

    subtitleInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            let content = event.target.result;
            
            if (file.name.toLowerCase().endsWith('.srt')) {
                content = srtToVtt(content);
            }

            const blob = new Blob([content], { type: 'text/vtt' });
            const url = URL.createObjectURL(blob);
            
            const currentTime = player.currentTime;
            const wasPlaying = player.playing;

            const newTrack = {
                kind: 'captions',
                label: file.name.replace(/\.[^/.]+$/, "") || 'Uploaded Subtitles',
                srclang: 'en',
                src: url,
                default: true,
            };

            player.once('ready', () => {
                loadHls(streamUrl);

                setTimeout(() => {
                    player.currentTime = currentTime;
                    
                    player.toggleCaptions(true);
                    player.currentTrack = 0;

                    if (wasPlaying) {
                        const playPromise = player.play();
                        if(playPromise) playPromise.catch(err => console.log("Auto-resume blocked:", err));
                    }
                }, 100);
            });

            player.source = {
                type: 'video',
                title: 'Stream',
                sources: [
                    { src: streamUrl, type: 'application/x-mpegURL' }
                ],
                tracks: [newTrack],
            };
        };
        
        reader.readAsText(file);
    });

    loadHls(streamUrl);

    document.addEventListener('keydown', (e) => {
        if (document.activeElement.tagName === 'INPUT') return;
        const key = e.key.toLowerCase();
        if (key === 'l') player.forward(10);
        if (key === 'j') player.rewind(10);
    });
});