/**
 * WeatherAPI - Utility untuk handle semua API calls ke OpenWeatherMap
 * Ini adalah contoh implementation yang bisa diperluas untuk backend integration
 */

class WeatherAPI {
    constructor(apiKey) {
        this.apiKey = apiKey;
        this.baseUrl = 'https://api.openweathermap.org/data/2.5';
        this.requestTimeout = 10000; // 10 seconds
    }

    /**
     * Fetch weather berdasarkan nama kota
     * @param {string} city - Nama kota
     * @param {string} units - Satuan (metric, imperial)
     * @returns {Promise<Object>} - Weather data
     */
    async getWeatherByCity(city, units = 'metric') {
        return this._makeRequest(`/weather?q=${city}&units=${units}`);
    }

    /**
     * Fetch weather berdasarkan koordinat (latitude, longitude)
     * @param {number} lat - Latitude
     * @param {number} lon - Longitude
     * @param {string} units - Satuan (metric, imperial)
     * @returns {Promise<Object>} - Weather data
     */
    async getWeatherByCoordinates(lat, lon, units = 'metric') {
        return this._makeRequest(`/weather?lat=${lat}&lon=${lon}&units=${units}`);
    }

    /**
     * Fetch forecast 5 hari
     * @param {string} city - Nama kota
     * @param {string} units - Satuan (metric, imperial)
     * @returns {Promise<Object>} - Forecast data
     */
    async getForecast(city, units = 'metric') {
        return this._makeRequest(`/forecast?q=${city}&units=${units}`);
    }

    /**
     * Search kota dengan autocomplete
     * @param {string} query - Query string
     * @returns {Promise<Array>} - Array of cities
     */
    async searchCities(query) {
        return this._makeRequest(`/find?q=${query}&type=like`);
    }

    /**
     * Get current user location menggunakan Geolocation API
     * @returns {Promise<Object>} - {latitude, longitude}
     */
    async getUserLocation() {
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject(new Error('Geolocation is not supported'));
                return;
            }

            navigator.geolocation.getCurrentPosition(
                (position) => {
                    resolve({
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude
                    });
                },
                (error) => {
                    reject(new Error(`Geolocation error: ${error.message}`));
                }
            );
        });
    }

    /**
     * Private method untuk membuat HTTP requests
     * @param {string} endpoint - API endpoint
     * @returns {Promise<Object>} - Response data
     */
    async _makeRequest(endpoint) {
        const url = `${this.baseUrl}${endpoint}&appid=${this.apiKey}`;

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), this.requestTimeout);

            const response = await fetch(url, {
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(
                    errorData.message || `HTTP ${response.status}: ${response.statusText}`
                );
            }

            return await response.json();

        } catch (error) {
            if (error.name === 'AbortError') {
                throw new Error('Request timeout - API took too long to respond');
            }
            throw error;
        }
    }

    /**
     * Format weather data untuk display
     * @param {Object} data - Raw weather data dari API
     * @returns {Object} - Formatted weather data
     */
    static formatWeatherData(data) {
        return {
            city: data.name,
            country: data.sys.country,
            temperature: Math.round(data.main.temp),
            feelsLike: Math.round(data.main.feels_like),
            humidity: data.main.humidity,
            pressure: data.main.pressure,
            windSpeed: (data.wind.speed * 3.6).toFixed(1), // m/s ke km/h
            description: data.weather[0].main,
            icon: data.weather[0].icon,
            cloudiness: data.clouds.all,
            visibility: (data.visibility / 1000).toFixed(1), // m ke km
            sunrise: new Date(data.sys.sunrise * 1000),
            sunset: new Date(data.sys.sunset * 1000)
        };
    }

    /**
     * Get weather icon URL
     * @param {string} iconCode - Icon code dari API
     * @param {string} size - Icon size (1x, 2x, 4x)
     * @returns {string} - Icon URL
     */
    static getIconUrl(iconCode, size = '4x') {
        return `https://openweathermap.org/img/wn/${iconCode}@${size}.png`;
    }
}

// Export untuk digunakan di app (jika menggunakan module system)
// export default WeatherAPI;