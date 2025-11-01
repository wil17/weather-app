const { createApp } = Vue;

const app = createApp({
    data() {
        return {
            // API Configuration
            API_KEY: '522779bb59dff48f21ac2e13854dcfa1',
            BASE_URL: 'https://api.openweathermap.org/data/2.5',
            
            // State Management
            searchQuery: '',
            currentWeather: null,
            bookmarks: [],
            searchHistory: [],
            searchSuggestions: [],
            loading: false,
            error: '',
            lastUpdated: '',
            
            // New Features
            forecast5Day: [],
            hourlyForecast: [],
            airQuality: null,
            showSearchSuggestions: false,
            showForecast: true,
            showHourly: false,
            
            // Bonus Features
            darkMode: false,
            tempUnit: 'C',
            showHistory: false,
            showComparison: false,
            comparisonCities: [],
            autoRefreshEnabled: true,
            autoRefreshInterval: null,
            
            // Constants
            STORAGE_KEY: 'weatherAppBookmarks',
            HISTORY_KEY: 'weatherSearchHistory',
            PREFS_KEY: 'weatherAppPreferences',
            MAX_HISTORY: 10,
            REFRESH_INTERVAL: 600000,
            CACHE_DURATION: 300000,
            weatherCache: new Map()
        };
    },
    
    computed: {
        isBookmarked() {
            return this.currentWeather && 
                   this.bookmarks.includes(this.currentWeather.name);
        },
        
        displayTemp() {
            if (!this.currentWeather) return 0;
            return this.tempUnit === 'C' 
                ? Math.round(this.currentWeather.main.temp)
                : Math.round((this.currentWeather.main.temp * 9/5) + 32);
        },
        
        displayFeelsLike() {
            if (!this.currentWeather) return 0;
            return this.tempUnit === 'C'
                ? Math.round(this.currentWeather.main.feels_like)
                : Math.round((this.currentWeather.main.feels_like * 9/5) + 32);
        },
        
        sunTimes() {
            if (!this.currentWeather) return null;
            return {
                sunrise: new Date(this.currentWeather.sys.sunrise * 1000),
                sunset: new Date(this.currentWeather.sys.sunset * 1000)
            };
        },
        
        aqiLabel() {
            if (!this.airQuality) return 'N/A';
            const aqi = this.airQuality.list[0].main.aqi;
            const labels = ['Good', 'Fair', 'Moderate', 'Poor', 'Very Poor'];
            return labels[aqi - 1] || 'N/A';
        },
        
        aqiColor() {
            if (!this.airQuality) return '#888888';
            const aqi = this.airQuality.list[0].main.aqi;
            const colors = ['#10b981', '#84cc16', '#f59e0b', '#ef4444', '#7c3aed'];
            return colors[aqi - 1] || '#888888';
        }
    },
    
    methods: {
        // ===== MAIN WEATHER METHODS =====
        
        async searchWeather() {
            if (!this.searchQuery.trim()) {
                this.error = 'Please enter a city name';
                return;
            }
            
            await this.fetchWeather(this.searchQuery.trim());
            this.addToHistory(this.searchQuery.trim());
            this.searchQuery = '';
            this.showHistory = false;
            this.showSearchSuggestions = false;
        },
        
        async fetchWeather(city) {
            this.loading = true;
            this.error = '';
            
            try {
                const cached = this.getCachedWeather(city);
                if (cached) {
                    this.currentWeather = cached;
                    this.updateLastUpdated();
                    await this.fetchAdditionalData(cached.coord.lat, cached.coord.lon);
                    this.loading = false;
                    return;
                }
                
                const response = await fetch(
                    `${this.BASE_URL}/weather?q=${city}&appid=${this.API_KEY}&units=metric`
                );
                
                if (!response.ok) {
                    if (response.status === 404) {
                        throw new Error('City not found');
                    }
                    throw new Error('Failed to fetch weather data');
                }
                
                const data = await response.json();
                this.currentWeather = data;
                this.cacheWeather(city, data);
                this.updateLastUpdated();
                
                // Fetch additional data
                await this.fetchAdditionalData(data.coord.lat, data.coord.lon);
                
                this.error = '';
                this.showNotification(`Weather for ${data.name} loaded!`, 'success');
                
            } catch (err) {
                this.error = err.message || 'An error occurred';
                this.currentWeather = null;
                this.showNotification(this.error, 'error');
            } finally {
                this.loading = false;
            }
        },
        
        // ===== NEW: FETCH ADDITIONAL DATA =====
        
        async fetchAdditionalData(lat, lon) {
            try {
                // Fetch 5-Day Forecast
                await this.fetch5DayForecast(lat, lon);
                
                // Fetch Hourly Forecast
                await this.fetchHourlyForecast(lat, lon);
                
                // Fetch Air Quality
                await this.fetchAirQuality(lat, lon);
            } catch (err) {
                console.error('Error fetching additional data:', err);
            }
        },
        
        async fetch5DayForecast(lat, lon) {
            try {
                const response = await fetch(
                    `${this.BASE_URL}/forecast?lat=${lat}&lon=${lon}&appid=${this.API_KEY}&units=metric`
                );
                
                if (!response.ok) throw new Error('Forecast fetch failed');
                
                const data = await response.json();
                
                // Group by day (take 1 forecast per day at noon)
                const dailyForecasts = {};
                data.list.forEach(item => {
                    const date = new Date(item.dt * 1000);
                    const day = date.toLocaleDateString();
                    
                    // Get forecast closest to noon
                    if (!dailyForecasts[day] || 
                        Math.abs(date.getHours() - 12) < Math.abs(new Date(dailyForecasts[day].dt * 1000).getHours() - 12)) {
                        dailyForecasts[day] = item;
                    }
                });
                
                // Convert to array and take first 5 days
                this.forecast5Day = Object.values(dailyForecasts).slice(1, 6);
                
            } catch (err) {
                console.error('Error fetching 5-day forecast:', err);
            }
        },
        
        async fetchHourlyForecast(lat, lon) {
            try {
                const response = await fetch(
                    `${this.BASE_URL}/forecast?lat=${lat}&lon=${lon}&appid=${this.API_KEY}&units=metric`
                );
                
                if (!response.ok) throw new Error('Hourly forecast fetch failed');
                
                const data = await response.json();
                
                // Take first 8 hours (3-hour intervals = 8 items = 24 hours)
                this.hourlyForecast = data.list.slice(0, 8);
                
            } catch (err) {
                console.error('Error fetching hourly forecast:', err);
            }
        },
        
        async fetchAirQuality(lat, lon) {
            try {
                const response = await fetch(
                    `${this.BASE_URL}/air_pollution?lat=${lat}&lon=${lon}&appid=${this.API_KEY}`
                );
                
                if (!response.ok) throw new Error('Air quality fetch failed');
                
                this.airQuality = await response.json();
                
            } catch (err) {
                console.error('Error fetching air quality:', err);
                this.airQuality = null;
            }
        },
        
        // ===== NEW: SEARCH AUTOCOMPLETE =====
        
        async getSearchSuggestions() {
            if (!this.searchQuery.trim() || this.searchQuery.length < 2) {
                this.searchSuggestions = [];
                this.showSearchSuggestions = false;
                return;
            }
            
            try {
                const response = await fetch(
                    `${this.BASE_URL}/find?q=${this.searchQuery}&type=like&appid=${this.API_KEY}`
                );
                
                if (!response.ok) throw new Error('Search failed');
                
                const data = await response.json();
                
                // Get unique cities, limit to 10
                const seen = new Set();
                this.searchSuggestions = data.list
                    .filter(item => {
                        const key = `${item.name}-${item.sys?.country}`;
                        if (seen.has(key)) return false;
                        seen.add(key);
                        return true;
                    })
                    .slice(0, 10);
                
                this.showSearchSuggestions = this.searchSuggestions.length > 0;
                
            } catch (err) {
                console.error('Error getting suggestions:', err);
                this.searchSuggestions = [];
                this.showSearchSuggestions = false;
            }
        },
        
        selectSuggestion(city) {
            this.searchQuery = city.name;
            this.showSearchSuggestions = false;
            this.searchWeather();
        },
        
        // ===== GEOLOCATION =====
        
        async getGeolocation() {
            this.loading = true;
            this.error = '';
            
            if (!navigator.geolocation) {
                this.error = 'Geolocation is not supported by your browser';
                this.loading = false;
                return;
            }
            
            navigator.geolocation.getCurrentPosition(
                async (position) => {
                    try {
                        const { latitude, longitude } = position.coords;
                        const response = await fetch(
                            `${this.BASE_URL}/weather?lat=${latitude}&lon=${longitude}&appid=${this.API_KEY}&units=metric`
                        );
                        
                        if (!response.ok) {
                            throw new Error('Failed to fetch weather for your location');
                        }
                        
                        const data = await response.json();
                        this.currentWeather = data;
                        this.updateLastUpdated();
                        
                        // Fetch additional data
                        await this.fetchAdditionalData(data.coord.lat, data.coord.lon);
                        
                        this.error = '';
                        this.showNotification(`Location detected: ${data.name}`, 'success');
                        
                    } catch (err) {
                        this.error = err.message;
                        this.showNotification(this.error, 'error');
                    } finally {
                        this.loading = false;
                    }
                },
                (err) => {
                    this.error = 'Unable to access your location';
                    this.showNotification(this.error, 'error');
                    this.loading = false;
                }
            );
        },
        
        // ===== BOOKMARK METHODS =====
        
        toggleBookmark() {
            if (!this.currentWeather) return;
            
            const cityName = this.currentWeather.name;
            
            if (this.isBookmarked) {
                this.removeBookmark(cityName);
            } else {
                this.bookmarks.push(cityName);
                this.saveBookmarks();
                this.showNotification(`${cityName} added to favorites!`, 'success');
            }
        },
        
        removeBookmark(city) {
            this.bookmarks = this.bookmarks.filter(b => b !== city);
            this.saveBookmarks();
            this.showNotification(`${city} removed from favorites`, 'info');
        },
        
        clearAllBookmarks() {
            if (confirm('Are you sure you want to clear all bookmarks?')) {
                this.bookmarks = [];
                this.saveBookmarks();
                this.showNotification('All bookmarks cleared', 'info');
            }
        },
        
        selectBookmark(city) {
            this.fetchWeather(city);
        },
        
        // ===== SEARCH HISTORY =====
        
        addToHistory(city) {
            this.searchHistory = this.searchHistory.filter(h => h !== city);
            this.searchHistory.unshift(city);
            if (this.searchHistory.length > this.MAX_HISTORY) {
                this.searchHistory.pop();
            }
            this.saveHistory();
        },
        
        selectFromHistory(city) {
            this.searchQuery = city;
            this.searchWeather();
        },
        
        clearHistory() {
            if (confirm('Clear search history?')) {
                this.searchHistory = [];
                const storage = new StorageManager();
                storage.delete(this.HISTORY_KEY);
                this.showNotification('Search history cleared', 'info');
            }
        },
        
        loadHistory() {
            const storage = new StorageManager();
            this.searchHistory = storage.load(this.HISTORY_KEY) || [];
        },
        
        // ===== TEMPERATURE TOGGLE =====
        
        toggleTempUnit() {
            this.tempUnit = this.tempUnit === 'C' ? 'F' : 'C';
            this.savePreferences();
            this.showNotification(`Temperature unit changed to °${this.tempUnit}`, 'success');
        },
        
        convertTemp(celsius) {
            if (this.tempUnit === 'F') {
                return Math.round((celsius * 9/5) + 32);
            }
            return Math.round(celsius);
        },
        
        // ===== DARK MODE =====
        
        toggleDarkMode() {
            this.darkMode = !this.darkMode;
            document.body.classList.toggle('dark-mode');
            this.savePreferences();
            this.showNotification(`${this.darkMode ? 'Dark' : 'Light'} mode enabled`, 'success');
        },
        
        // ===== WEATHER ALERTS =====
        
        getWeatherAlerts() {
            if (!this.currentWeather) return [];
            
            const alerts = [];
            const main = this.currentWeather.weather[0].main;
            const temp = this.currentWeather.main.temp;
            const windSpeed = this.currentWeather.wind.speed;
            
            if (['Thunderstorm', 'Tornado'].includes(main)) {
                alerts.push({
                    type: 'danger',
                    message: '⚠️ SEVERE WEATHER WARNING - Thunderstorm detected!'
                });
            }
            
            if (temp < -10) {
                alerts.push({
                    type: 'warning',
                    message: '❄️ EXTREME COLD - Temperature below -10°C'
                });
            }
            
            if (temp > 40) {
                alerts.push({
                    type: 'danger',
                    message: '🔥 EXTREME HEAT - Temperature above 40°C'
                });
            }
            
            if (windSpeed > 15) {
                alerts.push({
                    type: 'warning',
                    message: '💨 HIGH WINDS - Wind speed exceeds 50 km/h'
                });
            }
            
            if (this.currentWeather.main.humidity > 90) {
                alerts.push({
                    type: 'info',
                    message: '💧 HIGH HUMIDITY - Humidity exceeds 90%'
                });
            }
            
            // Air Quality Alert
            if (this.airQuality && this.airQuality.list[0].main.aqi >= 4) {
                alerts.push({
                    type: 'warning',
                    message: '😷 POOR AIR QUALITY - Consider staying indoors'
                });
            }
            
            return alerts;
        },
        
        // ===== COMPARISON FEATURE =====
        
        addToComparison() {
            if (!this.currentWeather) return;
            
            const cityName = this.currentWeather.name;
            if (!this.comparisonCities.find(c => c.name === cityName)) {
                this.comparisonCities.push({
                    name: cityName,
                    data: JSON.parse(JSON.stringify(this.currentWeather))
                });
                this.showNotification(`${cityName} added to comparison`, 'success');
            } else {
                this.showNotification(`${cityName} already in comparison`, 'info');
            }
        },
        
        removeFromComparison(cityName) {
            this.comparisonCities = this.comparisonCities.filter(c => c.name !== cityName);
            this.showNotification(`${cityName} removed from comparison`, 'info');
        },
        
        clearComparison() {
            this.comparisonCities = [];
            this.showNotification('Comparison cleared', 'info');
        },
        
        // ===== AUTO REFRESH =====
        
        startAutoRefresh() {
            if (this.autoRefreshInterval) {
                clearInterval(this.autoRefreshInterval);
            }
            
            this.autoRefreshInterval = setInterval(() => {
                if (this.currentWeather && this.autoRefreshEnabled) {
                    this.fetchWeather(this.currentWeather.name);
                }
            }, this.REFRESH_INTERVAL);
        },
        
        stopAutoRefresh() {
            if (this.autoRefreshInterval) {
                clearInterval(this.autoRefreshInterval);
            }
        },
        
        toggleAutoRefresh() {
            this.autoRefreshEnabled = !this.autoRefreshEnabled;
            this.savePreferences();
            this.showNotification(
                `Auto-refresh ${this.autoRefreshEnabled ? 'enabled' : 'disabled'}`,
                'success'
            );
        },
        
        // ===== EXPORT FUNCTIONALITY =====
        
        exportWeatherData() {
            if (!this.currentWeather) return;
            
            const data = {
                city: this.currentWeather.name,
                country: this.currentWeather.sys.country,
                temperature: this.currentWeather.main.temp,
                humidity: this.currentWeather.main.humidity,
                windSpeed: (this.currentWeather.wind.speed * 3.6).toFixed(1),
                description: this.currentWeather.weather[0].main,
                timestamp: new Date().toISOString()
            };
            
            const json = JSON.stringify(data, null, 2);
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `weather-${this.currentWeather.name}-${Date.now()}.json`;
            link.click();
            this.showNotification('Weather data exported!', 'success');
        },
        
        // ===== NOTIFICATIONS =====
        
        showNotification(message, type = 'success') {
            const toast = document.createElement('div');
            toast.className = `toast toast-${type}`;
            toast.textContent = message;
            document.body.appendChild(toast);
            
            setTimeout(() => toast.classList.add('show'), 10);
            
            setTimeout(() => {
                toast.classList.remove('show');
                setTimeout(() => toast.remove(), 300);
            }, 3000);
        },
        
        // ===== CACHING =====
        
        getCachedWeather(city) {
            if (this.weatherCache.has(city)) {
                const cached = this.weatherCache.get(city);
                if (Date.now() - cached.timestamp < this.CACHE_DURATION) {
                    return cached.data;
                }
            }
            return null;
        },
        
        cacheWeather(city, data) {
            this.weatherCache.set(city, {
                data,
                timestamp: Date.now()
            });
        },
        
        // ===== PRINT FEATURE =====
        
        printWeather() {
            if (!this.currentWeather) return;
            
            const printWindow = window.open('', '', 'width=800,height=600');
            const temp = this.displayTemp;
            
            printWindow.document.write(`
                <html>
                <head>
                    <title>Weather Report - ${this.currentWeather.name}</title>
                    <style>
                        body { font-family: Arial, sans-serif; padding: 20px; }
                        h1 { color: #3b82f6; }
                        .detail { margin: 10px 0; font-size: 16px; }
                        .label { font-weight: bold; }
                    </style>
                </head>
                <body>
                    <h1>Weather Report</h1>
                    <div class="detail">
                        <span class="label">City:</span> ${this.currentWeather.name}, ${this.currentWeather.sys.country}
                    </div>
                    <div class="detail">
                        <span class="label">Temperature:</span> ${temp}°${this.tempUnit}
                    </div>
                    <div class="detail">
                        <span class="label">Condition:</span> ${this.currentWeather.weather[0].main}
                    </div>
                    <div class="detail">
                        <span class="label">Humidity:</span> ${this.currentWeather.main.humidity}%
                    </div>
                    <div class="detail">
                        <span class="label">Wind Speed:</span> ${(this.currentWeather.wind.speed * 3.6).toFixed(1)} km/h
                    </div>
                    <div class="detail">
                        <span class="label">Pressure:</span> ${this.currentWeather.main.pressure} hPa
                    </div>
                    <div class="detail">
                        <span class="label">Generated:</span> ${new Date().toLocaleString()}
                    </div>
                </body>
                </html>
            `);
            
            printWindow.document.close();
            printWindow.print();
        },
        
        // ===== UTILITY METHODS =====
        
        updateLastUpdated() {
            const now = new Date();
            this.lastUpdated = now.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            });
        },
        
        saveBookmarks() {
            const storage = new StorageManager();
            storage.save(this.STORAGE_KEY, this.bookmarks);
        },
        
        loadBookmarks() {
            const storage = new StorageManager();
            this.bookmarks = storage.load(this.STORAGE_KEY) || [];
        },
        
        saveHistory() {
            const storage = new StorageManager();
            storage.save(this.HISTORY_KEY, this.searchHistory);
        },
        
        savePreferences() {
            const storage = new StorageManager();
            storage.save(this.PREFS_KEY, {
                darkMode: this.darkMode,
                tempUnit: this.tempUnit,
                autoRefreshEnabled: this.autoRefreshEnabled
            });
        },
        
        loadPreferences() {
            const storage = new StorageManager();
            const prefs = storage.load(this.PREFS_KEY) || {};
            
            this.darkMode = prefs.darkMode || false;
            this.tempUnit = prefs.tempUnit || 'C';
            this.autoRefreshEnabled = prefs.autoRefreshEnabled !== false;
            
            if (this.darkMode) {
                document.body.classList.add('dark-mode');
            }
        },
        
        refreshWeather() {
            if (this.currentWeather) {
                this.fetchWeather(this.currentWeather.name);
            }
        }
    },
    
    mounted() {
        this.loadPreferences();
        this.loadBookmarks();
        this.loadHistory();
        this.startAutoRefresh();
        
        console.log('✅ Weather App with Advanced Features initialized');
        console.log('📍 Features: 5-Day Forecast, Hourly Forecast, Air Quality, Search Autocomplete, Sunrise/Sunset');
        console.log('⚠️ Don\'t forget to replace API_KEY');
    },
    
    beforeUnmount() {
        this.stopAutoRefresh();
    }
});

app.mount('#app');