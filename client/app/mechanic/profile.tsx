import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert, Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import { createClient } from '@supabase/supabase-js';

// Initialize Supabase
const supabaseUrl = 'https://jurvyppjndbokswyapqt.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp1cnZ5cHBqbmRib2tzd3lhcHF0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjMxMjg1MzIsImV4cCI6MjA3ODcwNDUzMn0.-BDKj50cmdsnfqkU4lKtJoTfUhy6PfrqZf0_XaR0QnU';
const supabase = createClient(supabaseUrl, supabaseKey);

// Zod schema for form validation
const profileFormSchema = z.object({
  firstName: z.string().min(2, "First name must be at least 2 characters").optional().or(z.literal('')),
  lastName: z.string().min(2, "Last name must be at least 2 characters").optional().or(z.literal('')),
  email: z.string().email({ message: "Please enter a valid email address" }),
  username: z
    .string()
    .min(3, "Username must be at least 3 characters")
    .regex(/^[a-zA-Z0-9_]+$/, "Username can only contain letters, numbers, and underscores"),
  bio: z.string().max(500, "Bio must not exceed 500 characters").optional(),
  phoneNumber: z.string().optional(),
  profileImageUrl: z.string().optional(),
  specialization: z.array(z.string()).min(1, "Please select at least one specialization"),
  location: z
    .object({
      address: z.string().optional(),
      latitude: z.number().min(-90).max(90).optional(),
      longitude: z.number().min(-180).max(180).optional(),
      serviceRadius: z.number().min(0),
    })
    .optional(),
  pricing: z.object({
    hourlyRate: z.number().min(0, "Hourly rate must be at least 0"),
    minimumCharge: z.number().min(0, "Minimum charge must be at least 0"),
    travelFee: z.number().min(0, "Travel fee must be at least 0"),
    acceptsInsurance: z.boolean(),
  }),

  availability: z
    .object({
      isAvailable: z.boolean(),
      workingHours: z.object({
        monday: z.object({ start: z.string().optional(), end: z.string().optional(), isWorking: z.boolean() }).optional(),
        tuesday: z.object({ start: z.string().optional(), end: z.string().optional(), isWorking: z.boolean() }).optional(),
        wednesday: z.object({ start: z.string().optional(), end: z.string().optional(), isWorking: z.boolean() }).optional(),
        thursday: z.object({ start: z.string().optional(), end: z.string().optional(), isWorking: z.boolean() }).optional(),
        friday: z.object({ start: z.string().optional(), end: z.string().optional(), isWorking: z.boolean() }).optional(),
        saturday: z.object({ start: z.string().optional(), end: z.string().optional(), isWorking: z.boolean() }).optional(),
        sunday: z.object({ start: z.string().optional(), end: z.string().optional(), isWorking: z.boolean() }).optional(),
      }),
      timezone: z.string().optional(),
    })
    .optional(),
  
  certifications: z.array(z.object({
    documents: z.array(z.string()).optional(),
    name: z.string().optional(),
    issuingBody: z.string().optional(),
    issueDate: z.string().optional(),
    expiryDate: z.string().optional(),
    certificateNumber: z.string().optional(),
  })).optional(),

  businessInfo: z.object({
    businessName: z.string().optional().or(z.literal('')),
    businessLicense: z.string().optional().or(z.literal('')),
    insuranceProvider: z.string().optional().or(z.literal('')),
    insurancePolicyNumber: z.string().optional().or(z.literal('')),
    insuranceExpiry: z.string().optional().or(z.literal('')),
  }).optional(),
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;
const API_BASE_URL = "http://localhost:5001/api";

export default function MechanicProfile() {
  const router = useRouter();
  const { user, token, setUser } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  const [uploadingProfileImage, setUploadingProfileImage] = useState(false);
  // Remove local isAvailable state, use react-hook-form instead

  const {
    control,
    handleSubmit,
    formState: { errors, isValid },
    setValue,
    getValues,
    watch,
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    mode: 'onChange',
    defaultValues: {
      firstName: user?.firstName || '',
      lastName: user?.lastName || '',
      username: user?.username || '',
      email: user?.email || '',
      bio: '',
      phoneNumber: '',
      profileImageUrl: '',
      specialization: [],
      location: {
        address: "",
        latitude: undefined,
        longitude: undefined,
        serviceRadius: 25,
      },
      pricing: {
        hourlyRate: 0,
        minimumCharge: 0,
        travelFee: 0,
        acceptsInsurance: false,
      },
      availability: {
        isAvailable: true,
        workingHours: {
          monday: { start: "09:00", end: "17:00", isWorking: true },
          tuesday: { start: "09:00", end: "17:00", isWorking: true },
          wednesday: { start: "09:00", end: "17:00", isWorking: true },
          thursday: { start: "09:00", end: "17:00", isWorking: true },
          friday: { start: "09:00", end: "17:00", isWorking: true },
          saturday: { start: "09:00", end: "17:00", isWorking: false },
          sunday: { start: "09:00", end: "17:00", isWorking: false },
        },
        timezone: "UTC",
      },
      businessInfo: {
        businessName: '',
        businessLicense: '',
        insuranceProvider: '',
        insurancePolicyNumber: '',
        insuranceExpiry: '',
      },
    },
  });

  // Determine edit mode by checking for mechanic-specific fields in user (fallback to true if user exists)
  const isEditMode = !!user;

  useEffect(() => {
    async function fetchProfile() {
      if (!user?._id || !token) return;
      setProfileLoading(true);
      try {
        const res = await fetch(`${API_BASE_URL}/list/mechanics/${user._id}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });
        if (res.ok) {
          const data = await res.json();
          
          // Set basic fields
          if (data.firstName) setValue('firstName', data.firstName);
          if (data.lastName) setValue('lastName', data.lastName);
          if (data.email) setValue('email', data.email);
          if (data.username) setValue('username', data.username);
          if (data.bio) setValue('bio', data.bio);
          if (data.phoneNumber) setValue('phoneNumber', data.phoneNumber);
          if (data.profileImageUrl) setValue('profileImageUrl', data.profileImageUrl);
          if (data.specialization) setValue('specialization', data.specialization);
          
          // Set pricing
          if (data.pricing) {
            setValue('pricing', {
              hourlyRate: data.pricing.hourlyRate || 0,
              minimumCharge: data.pricing.minimumCharge || 0,
              travelFee: data.pricing.travelFee || 0,
              acceptsInsurance: data.pricing.acceptsInsurance || false,
            });
          }
          
          // Set availability with full working hours structure
          if (data.availability) {
            setValue('availability', {
              isAvailable: data.availability.isAvailable ?? true,
              workingHours: {
                monday: data.availability.workingHours?.monday || { start: '09:00', end: '17:00', isWorking: true },
                tuesday: data.availability.workingHours?.tuesday || { start: '09:00', end: '17:00', isWorking: true },
                wednesday: data.availability.workingHours?.wednesday || { start: '09:00', end: '17:00', isWorking: true },
                thursday: data.availability.workingHours?.thursday || { start: '09:00', end: '17:00', isWorking: true },
                friday: data.availability.workingHours?.friday || { start: '09:00', end: '17:00', isWorking: true },
                saturday: data.availability.workingHours?.saturday || { start: '09:00', end: '17:00', isWorking: false },
                sunday: data.availability.workingHours?.sunday || { start: '09:00', end: '17:00', isWorking: false },
              },
              timezone: data.availability.timezone || 'UTC',
            });
          }
          
          // Set certifications
          if (data.certifications) {
            setValue('certifications', data.certifications);
          }

          // Set business information
          if (data.businessInfo) {
            setValue('businessInfo', {
              businessName: data.businessInfo.businessName || '',
              businessLicense: data.businessInfo.businessLicense || '',
              insuranceProvider: data.businessInfo.insuranceProvider || '',
              insurancePolicyNumber: data.businessInfo.insurancePolicyNumber || '',
              insuranceExpiry: data.businessInfo.insuranceExpiry || '',
            });
          }
        }
      } catch (error) {
        console.error('Error fetching profile:', error);
      }
      setProfileLoading(false);
    }
    fetchProfile();
  }, [user?._id, token, setValue]);

  // Set form title and button text based on mode
  const formTitle = isEditMode ? "Edit Mechanic Profile" : "Create Mechanic Profile";
  const formSubtitle = isEditMode
    ? "Update your professional and business information."
    : "Fill out your details to create your mechanic profile.";
  const buttonText = isEditMode ? "Update Profile" : "Create Profile";

  const onSubmit = async (data: ProfileFormValues) => {
    console.log('🚀 onSubmit function called!');
    setIsLoading(true);
    
    // Detailed debugging

    
    try {
      const res = await fetch(`${API_BASE_URL}/list/mechanics/${user?._id}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });
      
      console.log('Response status:', res.status);
      console.log('Response ok:', res.ok);
      
      if (res.ok) {
        const responseData = await res.json();
        console.log('=== RESPONSE FROM SERVER ===');
        console.log(JSON.stringify(responseData, null, 2));
        console.log('Response availability:', JSON.stringify(responseData.availability, null, 2));
        
        // Update the user context with the latest data from server
        // This ensures firstName, lastName and other fields persist
        if (setUser && responseData) {
          console.log('🔄 Updating user context with latest data');
          setUser(responseData);
        }
        
        Alert.alert('Success', 'Profile updated successfully!');
      } else {
        const errorData = await res.json();
        console.error('=== ERROR RESPONSE ===');
        console.error('Status:', res.status);
        console.error('Error data:', errorData);
        Alert.alert('Error', errorData.error || 'Failed to update profile');
      }
    } catch (error) {
      console.error('=== NETWORK ERROR ===');
      console.error('Error:', error);
      console.error('Error message:', error instanceof Error ? error.message : 'Unknown error');
      Alert.alert('Error', 'Failed to update profile');
    } finally {
      setIsLoading(false);
    }
  };

  const specialization = [
    'Engine Repair',
    'Brake Systems',
    'Electrical',
    'AC/Heating',
    'Suspension', 
    'Exhaust', 
    'Diagnostics',
    'Transmission',
    'General Maintenance',
    'Other',
  ];

  const toggleExpandable = (section: string) => {
    if (expandedSection === section) {
      setExpandedSection(null);
    } else {
      setExpandedSection(section);
    }
  };

  // Upload profile image to Supabase
  const handleProfileImageUpload = async (file: File) => {
    setUploadingProfileImage(true);
    
    console.log('🖼️ Starting profile image upload...');
    console.log('File:', file.name, 'Size:', file.size, 'Type:', file.type);
    console.log('Supabase URL:', supabaseUrl);
    console.log('Supabase Key (first 20 chars):', supabaseKey.substring(0, 20));
    
    try {
      // First, test connection
      console.log('Testing Supabase connection...');
      const { data: buckets, error: listError } = await supabase.storage.listBuckets();
      console.log('Available buckets:', buckets);
      if (listError) {
        console.error('Error listing buckets:', listError);
      }

      const filePath = `profile-images/${Date.now()}_${file.name}`;
      console.log('Upload path:', filePath);

      // Upload file to Supabase
      const { data, error } = await supabase.storage
        .from('certificates')
        .upload(filePath, file);

      if (error) {
        console.error('❌ Supabase upload error:', error);
        console.error('Error details:', {
          message: error.message,
          statusCode: error.statusCode,
          error: error.error,
        });
        Alert.alert('Error', `Failed to upload: ${error.message}`);
        setUploadingProfileImage(false);
        return;
      }

      console.log('✅ Profile image uploaded successfully:', data);
      const publicUrl = data ? supabase.storage.from('certificates').getPublicUrl(data.path).data?.publicUrl : null;
      console.log('📎 Public URL:', publicUrl);
      
      if (publicUrl) {
        setValue('profileImageUrl', publicUrl);
        Alert.alert('Success', 'Profile image uploaded successfully!');
      }
    } catch (err: any) {
      console.error('❌ Unexpected error:', err);
      console.error('Error name:', err.name);
      console.error('Error message:', err.message);
      console.error('Error stack:', err.stack);
      Alert.alert('Error', `Upload failed: ${err.message || 'Unknown error'}`);
    } finally {
      setUploadingProfileImage(false);
    }
  };

  const handleProfileImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      handleProfileImageUpload(event.target.files[0]);
    }
  };

  const getCurrentLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Please grant location permissions to use this feature.');
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const { latitude, longitude } = location.coords;
      setValue('location.latitude', latitude);
      setValue('location.longitude', longitude);

      // Reverse geocode to get address
      const geocode = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });

      if (geocode.length > 0) {
        const address = `${geocode[0].street || ''} ${geocode[0].city || ''}, ${geocode[0].region || ''} ${geocode[0].postalCode || ''}`.trim();
        setValue('location.address', address);
      }

      Alert.alert('Success', 'Location set successfully!');
    } catch (error) {
      Alert.alert('Error', 'Failed to get location. Please enter manually.');
      console.error('Location error:', error);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{formTitle}</Text>
        <Text style={styles.subtitle}>{formSubtitle}</Text>
      </View>

      {/* Profile Image Header Section */}
      <View style={styles.profileHeader}>
        {watch('profileImageUrl') ? (
          <img 
            src={watch('profileImageUrl')} 
            alt="Profile" 
            style={{ 
              width: 120, 
              height: 120, 
              borderRadius: 60, 
              objectFit: 'cover',
              border: '4px solid #34C759',
              boxShadow: '0 6px 12px rgba(0,0,0,0.15)'
            }}
          />
        ) : (
          <View style={styles.placeholderAvatar}>
            <Text style={styles.placeholderAvatarText}>👤</Text>
          </View>
        )}
        <Text style={styles.profileHeaderName}>
          {watch('firstName') && watch('lastName') 
            ? `${watch('firstName')} ${watch('lastName')}` 
            : watch('username') || 'Mechanic Profile'}
        </Text>
        {watch('specialization') && watch('specialization').length > 0 && (
          <Text style={styles.profileHeaderSpecialty}>
            {watch('specialization').join(' • ')}
          </Text>
        )}
      </View>

      {profileLoading ? (
        <View style={{ padding: 40 }}>
          <Text>Loading profile...</Text>
        </View>
      ) : (
        <View style={styles.content}>
          {/* Basic Information Section */}
          <View style={styles.section}>
            <TouchableOpacity onPress={() => toggleExpandable('basic')}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Basic Information</Text>
                <Text style={styles.expandIcon}>{expandedSection === 'basic' ? '▼' : '▶'}</Text>
              </View>
            </TouchableOpacity>
            {expandedSection === 'basic' && (
            <View style={styles.expandableContent}>
            {/* Profile Image Upload - Prominent Display */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Profile Picture</Text>
              <Controller
                control={control}
                name="profileImageUrl"
                render={({ field: { value } }) => (
                  <View style={styles.profileImageContainer}>
                    {value ? (
                      <View style={styles.profileImageWrapper}>
                        <img 
                          src={value} 
                          alt="Profile" 
                          style={{ 
                            width: 150, 
                            height: 150, 
                            borderRadius: 75, 
                            objectFit: 'cover',
                            border: '3px solid #34C759',
                            boxShadow: '0 4px 8px rgba(0,0,0,0.2)'
                          }}
                        />
                        <Text style={styles.profileImageLabel}>✓ Profile Picture Uploaded</Text>
                      </View>
                    ) : (
                      <View style={styles.noProfileImage}>
                        <Text style={styles.noProfileImageText}>👤</Text>
                        <Text style={styles.noProfileImageLabel}>No profile picture yet</Text>
                      </View>
                    )}
                    
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg"
                      onChange={handleProfileImageChange}
                      style={{ display: 'none' }}
                      id="profileImageInput"
                    />
                    
                    <TouchableOpacity
                      style={styles.uploadLinkButton}
                      onPress={() => {
                        const input = document.getElementById('profileImageInput');
                        if (input) {
                          input.click();
                        }
                      }}
                      disabled={uploadingProfileImage}
                    >
                      <Text style={styles.uploadLinkText}>
                        {uploadingProfileImage 
                          ? '⏳ Uploading...' 
                          : value 
                            ? '📸 Change Profile Picture' 
                            : '📸 Upload Profile Picture'}
                      </Text>
                    </TouchableOpacity>
                    
                    {value ? (
                      <Text style={styles.imageUrlPreview}>
                        {`Image URL: ${value.substring(0, 60)}...`}
                      </Text>
                    ) : null}
                  </View>
                )}
              />
            </View>
            
            <View style={styles.inputGroup}>
              <Text style={styles.label}>First Name *</Text>
              <Controller
                control={control}
                name="firstName"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={[styles.input, errors.firstName && styles.inputError]}
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    placeholder="Enter your first name"
                  />
                )}
              />
              {errors.firstName && (
                <Text style={styles.errorText}>{errors.firstName.message}</Text>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Last Name *</Text>
              <Controller
                control={control}
                name="lastName"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={[styles.input, errors.lastName && styles.inputError]}
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    placeholder="Enter your last name"
                  />
                )}
              />
              {errors.lastName && (
                <Text style={styles.errorText}>{errors.lastName.message}</Text>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Username *</Text>
              <Controller
                control={control}
                name="username"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={[styles.input, styles.inputDisabled]}
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    editable={false}
                  />
                )}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Email *</Text>
              <Controller
                control={control}
                name="email"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={[styles.input, styles.inputDisabled]}
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    editable={false}
                    keyboardType="email-address"
                  />
                )}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Phone</Text>
              <Controller
                control={control}
                name="phoneNumber"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={styles.input}
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    placeholder="Enter your phone number"
                    keyboardType="phone-pad"
                  />
                )}
              />
            </View>
            </View>
            )}
          </View>

          {/* Professional Information Section */}
          <View style={styles.section}>
            <TouchableOpacity onPress={() => toggleExpandable('professional')}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Professional Information</Text>
                <Text style={styles.expandIcon}>{expandedSection === 'professional' ? '▼' : '▶'}</Text>
              </View>
            </TouchableOpacity>
            {expandedSection === 'professional' && (
            <View style={styles.expandableContent}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Specialization *</Text>
              <Controller
                control={control}
                name="specialization"
                render={({ field: { onChange, value } }) => (
                  <View>
                    {specialization.map((spec) => {
                      const isSelected = value.includes(spec);
                      return (
                        <TouchableOpacity
                          key={spec}
                          style={[
                            styles.checkboxOption,
                            isSelected && styles.checkboxOptionSelected,
                          ]}
                          onPress={() => {
                            if (isSelected) {
                              // Remove from selection
                              onChange(value.filter((item: string) => item !== spec));
                            } else {
                              // Add to selection
                              onChange([...value, spec]);
                            }
                          }}
                        >
                          <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                            {isSelected && <Text style={styles.checkmark}>✓</Text>}
                          </View>
                          <Text
                            style={[
                              styles.checkboxText,
                              isSelected && styles.checkboxTextSelected,
                            ]}
                          >
                            {spec}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              />
              {errors.specialization && (
                <Text style={styles.errorText}>{errors.specialization.message}</Text>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Hourly Rate ($)</Text>
              <Controller
                control={control}
                name="pricing.hourlyRate"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={styles.input}
                    onBlur={onBlur}
                    onChangeText={(text) => onChange(parseFloat(text) || 0)}
                    value={value?.toString() || ''}
                    placeholder="Enter your hourly rate"
                    keyboardType="numeric"
                  />
                )}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Minimum Charge ($)</Text>
              <Controller
                control={control}
                name="pricing.minimumCharge"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={styles.input}
                    onBlur={onBlur}
                    onChangeText={(text) => onChange(parseFloat(text) || 0)}
                    value={value?.toString() || ''}
                    placeholder="Enter your minimum charge"
                    keyboardType="numeric"
                  />
                )}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Travel Fee ($)</Text>
              <Controller
                control={control}
                name="pricing.travelFee"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={styles.input}
                    onBlur={onBlur}
                    onChangeText={(text) => onChange(parseFloat(text) || 0)}
                    value={value?.toString() || ''}
                    placeholder="Enter your travel fee"
                    keyboardType="numeric"
                  />
                )}
              />
            </View>

            <View style={styles.inputGroup}>
              <View style={styles.switchContainer}>
                <Text style={styles.label}>Accepts Insurance</Text>
                <Controller
                  control={control}
                  name="pricing.acceptsInsurance"
                  render={({ field: { onChange, value } }) => (
                    <Switch
                      value={value}
                      onValueChange={onChange}
                      trackColor={{ false: '#767577', true: '#81b0ff' }}
                      thumbColor={value ? '#f5dd4b' : '#f4f3f4'}
                    />
                  )}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Bio</Text>
              <Controller
                control={control}
                name="bio"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={[styles.textArea]}
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    placeholder="Tell customers about your experience and expertise"
                    multiline
                    numberOfLines={4}
                  />
                )}
              />
              {errors.bio && (
                <Text style={styles.errorText}>{errors.bio.message}</Text>
              )}
            </View>
            </View>
            )}
          </View>

          {/* Business Information Section */}
          <View style={styles.section}>
            <TouchableOpacity onPress={() => toggleExpandable('business')}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Business Information</Text>
                <Text style={styles.expandIcon}>{expandedSection === 'business' ? '▼' : '▶'}</Text>
              </View>
            </TouchableOpacity>
            {expandedSection === 'business' && (
            <View style={styles.expandableContent}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Business Name</Text>
                <Controller
                  control={control}
                  name="businessInfo.businessName"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={styles.input}
                      onBlur={onBlur}
                      onChangeText={onChange}
                      value={value || ''}
                      placeholder="Enter your business name"
                    />
                  )}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Business License</Text>
                <Controller
                  control={control}
                  name="businessInfo.businessLicense"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={styles.input}
                      onBlur={onBlur}
                      onChangeText={onChange}
                      value={value || ''}
                      placeholder="Enter your business license number"
                    />
                  )}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Insurance Provider</Text>
                <Controller
                  control={control}
                  name="businessInfo.insuranceProvider"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={styles.input}
                      onBlur={onBlur}
                      onChangeText={onChange}
                      value={value || ''}
                      placeholder="Enter your insurance provider"
                    />
                  )}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Insurance Policy Number</Text>
                <Controller
                  control={control}
                  name="businessInfo.insurancePolicyNumber"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={styles.input}
                      onBlur={onBlur}
                      onChangeText={onChange}
                      value={value || ''}
                      placeholder="Enter your insurance policy number"
                    />
                  )}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Insurance Expiry Date</Text>
                <Controller
                  control={control}
                  name="businessInfo.insuranceExpiry"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={styles.input}
                      onBlur={onBlur}
                      onChangeText={onChange}
                      value={value || ''}
                      placeholder="YYYY-MM-DD"
                    />
                  )}
                />
              </View>
            </View>
            )}
          </View>

          {/* Service Location Section */}
          <View style={[styles.section, styles.locationSection]}>
            <TouchableOpacity onPress={() => toggleExpandable('location')}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Service Location</Text>
                <Text style={styles.expandIcon}>{expandedSection === 'location' ? '▼' : '▶'}</Text>
              </View>
            </TouchableOpacity>
            {expandedSection === 'location' && (
            <View style={styles.expandableContent}>
              <View style={styles.requiredBadge}>
                <Text style={styles.requiredBadgeText}>
                  Required for Bookings
                </Text>
              </View>
              <Text style={styles.sectionDescription}>
                Set your service location so customers can find mechanics nearby
              </Text>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Service Address *</Text>
                <Controller
                  control={control}
                  name="location.address"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={styles.input}
                      onBlur={onBlur}
                      onChangeText={onChange}
                      value={value || ""}
                      placeholder="123 Main St, City, State ZIP"
                    />
                  )}
                />
                <TouchableOpacity
                  style={styles.geoButton}
                  onPress={getCurrentLocation}
                  activeOpacity={0.8}
                >
                  <LinearGradient
                    colors={['#667eea', '#764ba2', '#ff6b35']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.geoButtonGradient}
                  >
                    <Text style={styles.geoButtonText}>
                      📍 Use Current Location
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>

              <View style={styles.inputRow}>
                <View style={styles.inputHalf}>
                  <Text style={styles.label}>Latitude</Text>
                  <Controller
                    control={control}
                    name="location.latitude"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        style={styles.input}
                        onBlur={onBlur}
                        onChangeText={(text) =>
                          onChange(parseFloat(text) || undefined)
                        }
                        value={value?.toString() || ""}
                        placeholder="40.7128"
                        keyboardType="numeric"
                      />
                    )}
                  />
                </View>
                <View style={styles.inputHalf}>
                  <Text style={styles.label}>Longitude</Text>
                  <Controller
                    control={control}
                    name="location.longitude"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        style={styles.input}
                        onBlur={onBlur}
                        onChangeText={(text) =>
                          onChange(parseFloat(text) || undefined)
                        }
                        value={value?.toString() || ""}
                        placeholder="-74.0060"
                        keyboardType="numeric"
                      />
                    )}
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Service Radius (miles) *</Text>
                <Controller
                  control={control}
                  name="location.serviceRadius"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={styles.input}
                      onBlur={onBlur}
                      onChangeText={(text) =>
                        onChange(parseInt(text) || 25)
                      }
                      value={value?.toString() || "25"}
                      placeholder="25"
                      keyboardType="numeric"
                    />
                  )}
                />
                <Text style={styles.helpText}>
                  Maximum distance you&apos;re willing to travel for service calls
                </Text>
              </View>
            </View>
            )}
          </View>

          {/* Certifications Section */}
          <View style={styles.section}>
            <TouchableOpacity onPress={() => toggleExpandable('certifications')}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Certifications</Text>
                <Text style={styles.expandIcon}>{expandedSection === 'certifications' ? '▼' : '▶'}</Text>
              </View>
            </TouchableOpacity>
            {expandedSection === 'certifications' && (
            <View style={styles.expandableContent}>
            <Controller
              control={control}
              name="certifications"
              render={({ field: { onChange, value } }) => (
                <View>
                  {value?.map((cert, index) => (
                    <View key={index} style={styles.certificationGroup}>
                      <Text style={styles.label}>Certification Name *</Text>
                      <TextInput
                        style={styles.input}
                        value={cert.name || ''}
                        onChangeText={(text) => {
                          const updatedCerts = [...value];
                          updatedCerts[index].name = text;
                          onChange(updatedCerts);
                        }}
                        placeholder="Enter certification name"
                      />
                      <Text style={styles.label}>Issuing Body *</Text>
                      <TextInput
                        style={styles.input}
                        value={cert.issuingBody || ''}
                        onChangeText={(text) => {
                          const updatedCerts = [...value];
                          updatedCerts[index].issuingBody = text;
                          onChange(updatedCerts);
                        }}
                        placeholder="Enter issuing body"
                      />
                      <Text style={styles.label}>Issue Date *</Text>
                      <TextInput
                        style={styles.input}
                        value={cert.issueDate || ''}
                        onChangeText={(text) => {
                          const updatedCerts = [...value];
                          updatedCerts[index].issueDate = text;
                          onChange(updatedCerts);
                        }}
                        placeholder="YYYY-MM-DD"
                      />
                      <Text style={styles.label}>Expiry Date</Text>
                      <TextInput
                        style={styles.input}
                        value={cert.expiryDate || ''}
                        onChangeText={(text) => {
                          const updatedCerts = [...value];
                          updatedCerts[index].expiryDate = text;
                          onChange(updatedCerts);
                        }}
                        placeholder="YYYY-MM-DD"
                      />
                      <Text style={styles.label}>Certificate Number</Text>
                      <TextInput
                        style={styles.input}
                        value={cert.certificateNumber || ''}
                        onChangeText={(text) => {
                          const updatedCerts = [...value];
                          updatedCerts[index].certificateNumber = text;
                          onChange(updatedCerts);
                        }}
                        placeholder="Enter certificate number"
                      />
                      <TouchableOpacity
                        style={styles.removeButton}
                        onPress={() => {
                          const updatedCerts = value.filter((_, i) => i !== index);
                          onChange(updatedCerts);
                        }}
                      >
                        <Text style={styles.removeButtonText}>Remove</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                  <TouchableOpacity
                    style={styles.addButton}
                    onPress={() => {
                      const updatedCerts = value ? [...value, { documents: [], name: '', issuingBody: '', issueDate: '', expiryDate: '', certificateNumber: '' }] : [{ documents: [], name: '', issuingBody: '', issueDate: '', expiryDate: '', certificateNumber: '' }];
                      onChange(updatedCerts);
                    }}
                  >
                    <Text style={styles.addButtonText}>Add Certification</Text>
                  </TouchableOpacity>
                </View>
              )}
            />
            </View>
            )}
          </View>

          {/* Availability Section */}
          <View style={styles.section}>
            <TouchableOpacity onPress={() => toggleExpandable('availability')}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Availability</Text>
                <Text style={styles.expandIcon}>{expandedSection === 'availability' ? '▼' : '▶'}</Text>
              </View>
            </TouchableOpacity>
            {expandedSection === 'availability' && (
              <View style={styles.expandableContent}>
                <Controller
                  control={control}
                  name="availability.isAvailable"
                  render={({ field: { onChange, value } }) => (
                    <View style={styles.switchContainer}>
                      <Text style={styles.availabilityLabel}>Available for Work</Text>
                      <Switch value={!!value} onValueChange={onChange} />
                    </View>
                  )}
                />

                <Text style={styles.workingHoursTitle}>Working Hours</Text>
                {['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((day) => (
                  <View key={day} style={styles.daySchedule}>
                    <View style={styles.dayHeader}>
                      <Text style={styles.dayLabel}>{day.charAt(0).toUpperCase() + day.slice(1)}</Text>
                      <Controller
                        control={control}
                        name={`availability.workingHours.${day}.isWorking` as any}
                        render={({ field: { onChange, value } }) => (
                          <Switch
                            value={!!value}
                            onValueChange={onChange}
                            trackColor={{ false: '#767577', true: '#81b0ff' }}
                            thumbColor={value ? '#f5dd4b' : '#f4f3f4'}
                          />
                        )}
                      />
                    </View>
                    
                    <Controller
                      control={control}
                      name={`availability.workingHours.${day}.isWorking` as any}
                      render={({ field: { value: isWorking } }) => (
                        isWorking ? (
                          <View style={styles.timeInputs}>
                            <Controller
                              control={control}
                              name={`availability.workingHours.${day}.start` as any}
                              render={({ field: { onChange, value } }) => (
                                <View style={styles.timeInputWrapper}>
                                  <Text style={styles.timeLabel}>Start</Text>
                                  <TextInput
                                    style={styles.timeInput}
                                    value={value ? String(value) : ''}
                                    onChangeText={onChange}
                                    placeholder="09:00"
                                    placeholderTextColor="#999"
                                  />
                                </View>
                              )}
                            />
                            <Text style={styles.timeSeparator}>to</Text>
                            <Controller
                              control={control}
                              name={`availability.workingHours.${day}.end` as any}
                              render={({ field: { onChange, value } }) => (
                                <View style={styles.timeInputWrapper}>
                                  <Text style={styles.timeLabel}>End</Text>
                                  <TextInput
                                    style={styles.timeInput}
                                    value={value ? String(value) : ''}
                                    onChangeText={onChange}
                                    placeholder="17:00"
                                    placeholderTextColor="#999"
                                  />
                                </View>
                              )}
                            />
                          </View>
                        ) : (
                          <Text style={styles.closedText}>Closed</Text>
                        )
                      )}
                    />
                  </View>
                ))}

                <View style={styles.timezoneSection}>
                  <Text style={styles.label}>Timezone</Text>
                  <Controller
                    control={control}
                    name="availability.timezone"
                    render={({ field: { onChange, value } }) => (
                      <TextInput
                        style={styles.input}
                        value={value || 'UTC'}
                        onChangeText={onChange}
                        placeholder="America/New_York"
                      />
                    )}
                  />
                </View>
              </View>
            )}
          </View>
          
          <TouchableOpacity
            style={[styles.saveButton, isLoading && styles.saveButtonDisabled]}
            onPress={() => {
              console.log('💾 Save button clicked!');
              console.log('Current errors:', errors);
              console.log('Form is valid:', isValid);
              handleSubmit(
                (data) => {
                  console.log('✅ Validation passed, calling onSubmit');
                  onSubmit(data);
                },
                (errors) => {
                  console.error('❌ Validation failed!');
                  console.error('Validation errors:', errors);
                  Alert.alert('Validation Error', 'Please check all required fields');
                }
              )();
            }}
            disabled={isLoading}
          >
            <Text style={styles.saveButtonText}>
              {isLoading ? (isEditMode ? 'Updating...' : 'Creating...') : buttonText}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#fff',
    padding: 20,
    paddingTop: 50,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  profileHeader: {
    backgroundColor: '#fff',
    alignItems: 'center',
    padding: 30,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  placeholderAvatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#ddd',
  },
  placeholderAvatarText: {
    fontSize: 48,
    color: '#999',
  },
  profileHeaderName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 15,
  },
  profileHeaderSpecialty: {
    fontSize: 14,
    color: '#666',
    marginTop: 5,
    textAlign: 'center',
  },
  backButton: {
    marginBottom: 10,
  },
  backButtonText: {
    fontSize: 16,
    color: '#007AFF',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
  },
  subtitle: {
    fontSize: 15,
    color: '#666',
    marginTop: 4,
    marginBottom: 10,
    textAlign: 'center',
  },
  content: {
    padding: 20,
  },
  section: {
    backgroundColor: '#fff',
    padding: 20,
    marginBottom: 20,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 15,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  expandIcon: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '600',
  },
  locationSection: {
    borderWidth: 2,
    borderColor: '#667eea',
    shadowColor: '#667eea',
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  requiredBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#ff6b35',
  },
  requiredBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  sectionDescription: {
    fontSize: 14,
    color: '#666',
    marginBottom: 15,
  },
  primaryExpandable: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#007AFF',
    borderRadius: 8,
    marginBottom: 10,
  },
  expandableTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    flex: 1,
  },
  expandableSubtitle: {
    fontSize: 12,
    color: '#fff',
    opacity: 0.9,
    marginRight: 10,
  },
  expandableArrow: {
    fontSize: 14,
    color: '#fff',
    fontWeight: 'bold',
  },
  geoButton: {
    marginTop: 10,
    borderRadius: 25,
    overflow: 'hidden',
    shadowColor: '#667eea',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  geoButtonGradient: {
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  geoButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  inputHalf: {
    flex: 1,
  },
  helpText: {
    fontSize: 12,
    color: '#888',
    marginTop: 5,
    fontStyle: 'italic',
  },
  inputGroup: {
    marginBottom: 15,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  inputDisabled: {
    backgroundColor: '#f8f8f8',
    color: '#666',
  },
  inputError: {
    borderColor: '#ff4444',
  },
  textArea: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
    minHeight: 100,
    textAlignVertical: 'top',
  },
  errorText: {
    color: '#ff4444',
    fontSize: 12,
    marginTop: 5,
  },
  radioOption: {
    padding: 12,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: '#fff',
  },
  radioOptionSelected: {
    borderColor: '#007AFF',
    backgroundColor: '#f0f8ff',
  },
  radioText: {
    fontSize: 16,
    color: '#333',
  },
  radioTextSelected: {
    color: '#007AFF',
    fontWeight: '500',
  },
  // Checkbox styles for multiple selection specialization
  checkboxOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: '#fff',
  },
  checkboxOptionSelected: {
    borderColor: '#007AFF',
    backgroundColor: '#f0f8ff',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderColor: '#ddd',
    borderRadius: 4,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  checkboxSelected: {
    borderColor: '#007AFF',
    backgroundColor: '#007AFF',
  },
  checkmark: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  checkboxText: {
    fontSize: 16,
    color: '#333',
    flex: 1,
  },
  checkboxTextSelected: {
    color: '#007AFF',
    fontWeight: '500',
  },
  switchContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  saveButton: {
    backgroundColor: '#007AFF',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  saveButtonDisabled: {
    backgroundColor: '#cccccc',
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  certificationGroup: {
    marginBottom: 15,
  },
  removeButton: {
    backgroundColor: '#ff4444',
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  removeButtonText: {
    color: '#fff',
    fontWeight: '500',
  },
  addButton: {
    backgroundColor: '#007AFF',
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  addButtonText: {
    color: '#fff',
    fontWeight: '500',
  },
  uploadLinkButton: {
    backgroundColor: '#34C759',
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  uploadLinkText: {
    color: '#fff',
    fontWeight: '500',
  },
  profileImageContainer: {
    alignItems: 'center',
    marginVertical: 10,
  },
  profileImageWrapper: {
    alignItems: 'center',
    marginBottom: 10,
  },
  profileImageLabel: {
    fontSize: 14,
    color: '#34C759',
    fontWeight: '600',
    marginTop: 12,
    textAlign: 'center',
  },
  noProfileImage: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: '#e0e0e0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
    borderWidth: 3,
    borderColor: '#ccc',
    borderStyle: 'dashed',
  },
  noProfileImageText: {
    fontSize: 60,
    color: '#999',
  },
  noProfileImageLabel: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
    textAlign: 'center',
  },
  imageUrlPreview: {
    fontSize: 11,
    color: '#666',
    marginTop: 8,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  expandableContent: {
    padding: 10,
    backgroundColor: '#f9f9f9',
    borderRadius: 8,
  },
  availabilityLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  workingHoursTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginTop: 20,
    marginBottom: 12,
  },
  daySchedule: {
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  dayLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
    textTransform: 'capitalize',
  },
  timeInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  timeInputWrapper: {
    flex: 1,
  },
  timeLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  timeInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 6,
    padding: 8,
    fontSize: 14,
    backgroundColor: '#fff',
    textAlign: 'center',
  },
  timeSeparator: {
    fontSize: 14,
    color: '#666',
    marginHorizontal: 8,
  },
  closedText: {
    fontSize: 14,
    color: '#999',
    fontStyle: 'italic',
    marginTop: 8,
  },
  timezoneSection: {
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  debugButton: {
    backgroundColor: '#FFA500',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
    marginHorizontal: 20,
  },
  debugButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});